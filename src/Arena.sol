// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// @title Arena
/// @notice Two-player hidden-target duel on qorechain-diana (chain 9800).
/// @dev Board leaves are keccak256(abi.encodePacked(matchId, cell, hit, defender)).
///      `hit` is true only for the defender's single target cell; a hit wins.
contract Arena {
    // Lowercase addresses, per repo rules.
    address constant PQC_VERIFY = 0x0000000000000000000000000000000000000a01;
    address constant PQC_KEY_STATUS = 0x0000000000000000000000000000000000000a02;
    string constant CHAIN_ID = "qorechain-diana";

    uint256 public constant TIMEOUT = 1 hours;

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
    mapping(address => uint256) public nonce;
    uint256 public nextMatchId;

    event Created(uint256 indexed matchId, address creator, uint256 stake, bytes32 boardRoot);
    event Joined(uint256 indexed matchId, address joiner, bytes32 boardRoot);
    event Fired(uint256 indexed matchId, address player, uint256 cell);
    event Revealed(uint256 indexed matchId, address defender, uint256 cell, bool hit);
    event Finished(uint256 indexed matchId, address winner, uint256 amount);

    // ---- Player actions -------------------------------------------------

    function create(uint256 stake, bytes32 boardRoot, bytes calldata sig) external payable {
        require(stake > 0, "zero stake");
        require(msg.value == stake, "wrong stake");
        require(boardRoot != bytes32(0), "zero root");
        uint256 id = nextMatchId;
        _verifyPlayer(sig, "create", id, 0);

        Match storage m = matches[id];
        m.creator = msg.sender;
        m.stake = stake;
        m.creatorRoot = boardRoot;
        m.status = Status.Waiting;
        m.lastAction = block.timestamp;
        nextMatchId = id + 1;
        emit Created(id, msg.sender, stake, boardRoot);
    }

    function join(uint256 matchId, bytes32 boardRoot, bytes calldata sig) external payable {
        Match storage m = matches[matchId];
        require(m.stake != 0, "no match");
        require(m.status == Status.Waiting, "not waiting");
        require(msg.sender != m.creator, "creator cannot join");
        require(msg.value == m.stake, "wrong stake");
        require(boardRoot != bytes32(0), "zero root");
        _verifyPlayer(sig, "join", matchId, 0);

        m.joiner = msg.sender;
        m.joinerRoot = boardRoot;
        m.status = Status.Active;
        m.turn = m.creator;
        m.lastAction = block.timestamp;
        emit Joined(matchId, msg.sender, boardRoot);
    }

    function fire(uint256 matchId, uint256 cell, bytes calldata sig) external {
        Match storage m = matches[matchId];
        require(m.status == Status.Active, "not active");
        require(msg.sender == m.turn, "not your turn");
        require(!fired[matchId][msg.sender][cell], "already fired");
        _verifyPlayer(sig, "fire", matchId, cell);

        fired[matchId][msg.sender][cell] = true;
        m.pending = true;
        m.cell = cell;
        m.firingPlayer = msg.sender;
        m.turn = _opponent(m, msg.sender);
        m.lastAction = block.timestamp;
        emit Fired(matchId, msg.sender, cell);
    }

    function reveal(
        uint256 matchId,
        uint256 cell,
        bool hit,
        bytes32[] calldata merkleProof,
        bytes calldata sig
    ) external {
        Match storage m = matches[matchId];
        require(m.status == Status.Active, "not active");
        require(msg.sender == m.turn, "not your turn");
        require(m.pending && cell == m.cell, "no matching fire");
        _verifyPlayer(sig, hit ? "reveal-hit" : "reveal-miss", matchId, cell);

        bytes32 root = msg.sender == m.creator ? m.creatorRoot : m.joinerRoot;
        bytes32 leaf = keccak256(abi.encodePacked(matchId, cell, hit, msg.sender));
        _verifyProof(leaf, root, merkleProof);
        emit Revealed(matchId, msg.sender, cell, hit);

        m.pending = false;
        if (hit) {
            _settle(matchId, m.firingPlayer);
        } else {
            m.turn = m.firingPlayer;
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

    // ---- Signing --------------------------------------------------------

    /// @dev QoreX prefix + abi-encoded data: action, matchId, cell, nonce, chain id.
    function _message(string memory action, uint256 matchId, uint256 cell) internal view returns (bytes memory) {
        bytes memory prefix = abi.encodePacked("qorechain-msg-v1|", CHAIN_ID, "|arena|");
        return bytes.concat(prefix, abi.encode(action, matchId, cell, nonce[msg.sender], CHAIN_ID));
    }

    /// @dev Verifies msg.sender's ML-DSA-87 key and signature, then burns the nonce.
    function _verifyPlayer(bytes calldata sig, string memory action, uint256 matchId, uint256 cell) internal {
        require(sig.length == 4627, "bad sig length");
        bytes memory message = _message(action, matchId, cell);
        require(message.length != 0, "empty message");

        (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven) = _keyStatus(msg.sender);
        require(registered && algorithmId == 1 && possessionProven, "bad pqc key");
        require(pubkey.length == 2592, "bad pubkey length");

        (bool ok, bytes memory result) = PQC_VERIFY.staticcall(
            abi.encodeWithSignature("pqcVerify(bytes,bytes,bytes)", pubkey, sig, message)
        );
        if (!ok) revert("pqcVerify reverted");
        if (result.length < 32) revert("empty pqcVerify data");
        require(abi.decode(result, (bool)), "bad signature");
        nonce[msg.sender] += 1;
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

    function _verifyProof(bytes32 leaf, bytes32 root, bytes32[] calldata proof) internal pure {
        bytes32 computed = leaf;
        for (uint256 i; i < proof.length; i++) {
            bytes32 sibling = proof[i];
            computed = computed <= sibling
                ? keccak256(abi.encodePacked(computed, sibling))
                : keccak256(abi.encodePacked(sibling, computed));
        }
        require(computed == root, "bad proof");
    }

    function _settle(uint256 matchId, address winner) internal {
        Match storage m = matches[matchId];
        uint256 amount = m.joiner == address(0) ? m.stake : m.stake * 2;
        m.status = Status.Finished;
        m.pending = false;
        emit Finished(matchId, winner, amount);
        // Winner is a stored match participant, not arbitrary caller input.
        // forge-lint: disable-next-line(arbitrary-send-eth)
        (bool ok, ) = payable(winner).call{value: amount}("");
        require(ok, "payout failed");
    }
}
