// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// @title Arena
/// @notice Two-player hidden-target duel on qorechain-diana (chain 9800).
/// @dev Fixed-depth tree: depth 4, 16 cells, leaf at index `cell` is
///      keccak256(abi.encodePacked(matchId, cell, hit, defender)); the path is
///      indexed by the bits of `cell`. `hit` is true only for the defender's
///      single target cell; a hit wins.
contract Arena {
    // Lowercase addresses, per repo rules.
    address constant PQC_VERIFY = 0x0000000000000000000000000000000000000a01;
    address constant PQC_KEY_STATUS = 0x0000000000000000000000000000000000000a02;
    string constant CHAIN_ID = "qorechain-diana";

    uint256 public constant TIMEOUT = 1 hours;
    uint256 public constant BOARD_DEPTH = 4;
    uint256 public constant MAX_CELLS = 1 << BOARD_DEPTH;

    enum Status { Waiting, Active, Finished }

    struct Match {
        address creator;
        address joiner;
        uint256 stake;
        bytes32 creatorRoot;
        bytes32 joinerRoot;
        Status status;
        address turn;
        bool pending;
        uint256 cell;
        address firingPlayer;
        uint256 lastAction;
    }

    mapping(uint256 => Match) public matches;
    mapping(uint256 => mapping(address => mapping(uint256 => bool))) public fired;
    mapping(uint256 => mapping(address => uint256)) public nonce;
    mapping(address => uint256) public credits;
    uint256 public nextMatchId;

    event Created(uint256 indexed matchId, address creator, uint256 stake, bytes32 boardRoot);
    event Joined(uint256 indexed matchId, address joiner, bytes32 boardRoot);
    event Fired(uint256 indexed matchId, address player, uint256 cell);
    event Revealed(uint256 indexed matchId, address defender, uint256 cell, bool hit);
    event Finished(uint256 indexed matchId, address winner, uint256 amount);

    // ---- Player actions -------------------------------------------------

    function create(uint256 stake, bytes32 boardRoot, address player, bytes calldata sig) external payable {
        require(stake > 0, "zero stake");
        require(msg.value == stake, "wrong stake");
        require(boardRoot != bytes32(0), "zero root");
        uint256 id = nextMatchId;
        _verifyPlayer(sig, player, "create", id, abi.encode(stake, boardRoot));

        Match storage m = matches[id];
        m.creator = player;
        m.stake = stake;
        m.creatorRoot = boardRoot;
        m.status = Status.Waiting;
        m.lastAction = block.timestamp;
        nextMatchId = id + 1;
        emit Created(id, player, stake, boardRoot);
    }

    function join(uint256 matchId, bytes32 boardRoot, address player, bytes calldata sig) external payable {
        Match storage m = matches[matchId];
        require(m.stake != 0, "no match");
        require(m.status == Status.Waiting, "not waiting");
        require(player != m.creator, "creator cannot join");
        require(msg.value == m.stake, "wrong stake");
        require(boardRoot != bytes32(0), "zero root");
        bytes32 joinerKeyHash = _verifyPlayer(sig, player, "join", matchId, abi.encode(boardRoot));
        require(joinerKeyHash != _pubkeyHash(m.creator), "duplicate key");

        m.joiner = player;
        m.joinerRoot = boardRoot;
        m.status = Status.Active;
        m.turn = m.creator;
        m.lastAction = block.timestamp;
        emit Joined(matchId, player, boardRoot);
    }

    function fire(uint256 matchId, uint256 cell, address player, bytes calldata sig) external {
        Match storage m = matches[matchId];
        require(m.status == Status.Active, "not active");
        require(player == m.turn, "not your turn");
        require(cell < MAX_CELLS, "bad cell");
        require(!fired[matchId][player][cell], "already fired");
        _verifyPlayer(sig, player, "fire", matchId, abi.encode(cell));

        fired[matchId][player][cell] = true;
        m.pending = true;
        m.cell = cell;
        m.firingPlayer = player;
        m.turn = _opponent(m, player);
        m.lastAction = block.timestamp;
        emit Fired(matchId, player, cell);
    }

    function reveal(
        uint256 matchId,
        uint256 cell,
        bool hit,
        bytes32[] calldata merkleProof,
        address player,
        bytes calldata sig
    ) external {
        Match storage m = matches[matchId];
        require(m.status == Status.Active, "not active");
        require(player == m.turn, "not your turn");
        require(cell < MAX_CELLS, "bad cell");
        require(m.pending && cell == m.cell, "no matching fire");
        _verifyPlayer(sig, player, hit ? "reveal-hit" : "reveal-miss", matchId, abi.encode(cell, hit, merkleProof));

        bytes32 root = player == m.creator ? m.creatorRoot : m.joinerRoot;
        bytes32 leaf = keccak256(abi.encodePacked(matchId, cell, hit, player));
        _verifyProof(leaf, cell, root, merkleProof);
        emit Revealed(matchId, player, cell, hit);

        m.pending = false;
        if (hit) {
            _settle(matchId, m.firingPlayer);
        } else {
            // Roles alternate: the defender becomes the next firing player.
            m.turn = player;
            m.lastAction = block.timestamp;
        }
    }

    /// @notice Permissionless timeout claim. The delinquent player loses.
    function claimTimeout(uint256 matchId) external {
        Match storage m = matches[matchId];
        require(m.stake != 0, "no match");
        require(m.status != Status.Finished, "finished");
        // Timeout windows intentionally use wall-clock time.
        // forge-lint: disable-next-line(block-timestamp)
        require(block.timestamp > m.lastAction + TIMEOUT, "not timed out");
        address winner = m.status == Status.Waiting ? m.creator : _opponent(m, m.turn);
        _settle(matchId, winner);
    }

    /// @notice Withdraw settled winnings. No player action or signature is needed.
    function withdraw() external {
        uint256 amount = credits[msg.sender];
        require(amount != 0, "no credits");
        credits[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "withdraw failed");
    }

    // ---- Signing --------------------------------------------------------

    /// @dev QoreX prefix + abi-encoded data: chain id, contract, match id,
    ///      player, action, action params, nonce.
    function _message(address player, string memory action, uint256 matchId, bytes memory params)
        internal
        view
        returns (bytes memory)
    {
        bytes memory prefix = abi.encodePacked("qorechain-msg-v1|", CHAIN_ID, "|arena|");
        return bytes.concat(
            prefix,
            abi.encode(CHAIN_ID, address(this), matchId, player, action, params, nonce[matchId][player])
        );
    }

    /// @dev Verifies the explicit player's ML-DSA-87 key and signature, then burns that player's match nonce.
    function _verifyPlayer(
        bytes calldata sig,
        address player,
        string memory action,
        uint256 matchId,
        bytes memory params
    ) internal returns (bytes32 pubkeyHash) {
        require(sig.length == 4627, "bad sig length");
        require(player != address(0), "zero player");
        bytes memory message = _message(player, action, matchId, params);
        require(message.length != 0, "empty message");

        (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven) = _keyStatus(player);
        require(registered && algorithmId == 1 && possessionProven, "bad pqc key");
        require(pubkey.length == 2592, "bad pubkey length");

        (bool ok, bytes memory result) = PQC_VERIFY.staticcall(
            abi.encodeWithSignature("pqcVerify(bytes,bytes,bytes)", pubkey, sig, message)
        );
        if (!ok) revert("pqcVerify reverted");
        if (result.length < 32) revert("empty pqcVerify data");
        require(abi.decode(result, (bool)), "bad signature");
        pubkeyHash = keccak256(pubkey);
        nonce[matchId][player] += 1;
    }

    function _pubkeyHash(address player) internal view returns (bytes32) {
        (, , bytes memory pubkey, ) = _keyStatus(player);
        return keccak256(pubkey);
    }

    /// @dev pqcKeyStatus has shipped as both 3- and 4-value returns. Decode both.
    function _keyStatus(address account)
        internal
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven)
    {
        (bool ok, bytes memory data) = PQC_KEY_STATUS.staticcall(
            abi.encodeWithSignature("pqcKeyStatus(address)", account)
        );
        if (!ok) revert("pqcKeyStatus reverted");
        if (data.length < 0x80) revert("empty pqcKeyStatus data");

        uint256 offset;
        uint256 r;
        uint256 a;
        uint256 p;
        assembly {
            r := mload(add(data, 0x20))
            a := mload(add(data, 0x40))
            offset := mload(add(data, 0x60))
        }
        require(a <= type(uint8).max, "bad algorithm id");
        registered = r != 0;
        // Safe: `a` is checked against type(uint8).max above.
        // forge-lint: disable-next-line(unsafe-typecast)
        algorithmId = uint8(a);

        if (offset == 0x60) {
            // Legacy 3-value shape has no possession flag; accepted per AGENTS.md.
            possessionProven = true;
        } else if (offset == 0x80) {
            assembly { p := mload(add(data, 0x80)) }
            possessionProven = p != 0;
        } else {
            revert("unexpected key status shape");
        }

        require(offset + 0x20 <= data.length, "malformed key status");
        uint256 len;
        assembly { len := mload(add(data, add(offset, 0x20))) }
        require(offset + 0x20 + len <= data.length, "malformed key status");
        pubkey = new bytes(len);
        for (uint256 i; i < len; i++) {
            pubkey[i] = data[offset + 0x20 + i];
        }
    }

    // ---- Helpers --------------------------------------------------------

    function _opponent(Match storage m, address player) internal view returns (address) {
        if (player == m.creator) return m.joiner;
        if (player == m.joiner) return m.creator;
        revert("not participant");
    }

    function _verifyProof(bytes32 leaf, uint256 cell, bytes32 root, bytes32[] calldata proof) internal pure {
        require(proof.length == BOARD_DEPTH, "bad proof length");
        bytes32 computed = leaf;
        for (uint256 i; i < BOARD_DEPTH; i++) {
            bytes32 sibling = proof[i];
            if (((cell >> i) & 1) == 0) {
                computed = keccak256(abi.encodePacked(computed, sibling));
            } else {
                computed = keccak256(abi.encodePacked(sibling, computed));
            }
        }
        require(computed == root, "bad proof");
    }

    function _settle(uint256 matchId, address winner) internal {
        Match storage m = matches[matchId];
        uint256 amount = m.joiner == address(0) ? m.stake : m.stake * 2;
        m.status = Status.Finished;
        m.pending = false;
        credits[winner] += amount;
        emit Finished(matchId, winner, amount);
    }
}
