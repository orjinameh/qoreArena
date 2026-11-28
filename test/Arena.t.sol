// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {Arena} from "../src/Arena.sol";

interface IKeyStatusMock {
    function set(address, bool, uint8, bytes calldata, bool, bool, bool) external;
}

interface IVerifyMock {
    function setEmpty(bool) external;
}

contract MockKeyStatus {
    struct Info {
        bool registered;
        uint8 algorithmId;
        bytes pubkey;
        bool possession;
        bool legacy;
        bool empty;
    }

    mapping(address => Info) public infos;

    function set(address a, bool r, uint8 alg, bytes calldata pk, bool pos, bool legacy_, bool empty_) external {
        Info storage i = infos[a];
        i.registered = r;
        i.algorithmId = alg;
        i.pubkey = pk;
        i.possession = pos;
        i.legacy = legacy_;
        i.empty = empty_;
    }

    fallback(bytes calldata data) external returns (bytes memory) {
        address a = abi.decode(data[4:], (address));
        Info storage i = infos[a];
        if (i.empty) return "";
        if (i.legacy) return abi.encode(i.registered, i.algorithmId, i.pubkey);
        return abi.encode(i.registered, i.algorithmId, i.pubkey, i.possession);
    }
}

/// @dev Fake scheme: sig[0:32] = keccak256(abi.encodePacked(pubkey, message)).
contract MockVerify {
    bool public empty;

    function setEmpty(bool v) external {
        empty = v;
    }

    fallback(bytes calldata data) external returns (bytes memory) {
        if (empty) return "";
        (bytes memory pk, bytes memory sig, bytes memory message) =
            abi.decode(data[4:], (bytes, bytes, bytes));
        if (sig.length != 4627) return abi.encode(false);
        bytes32 expected = keccak256(abi.encodePacked(pk, message));
        bytes32 provided;
        assembly {
            provided := mload(add(sig, 0x20))
        }
        return abi.encode(provided == expected);
    }
}

contract RejectingWinner {
    Arena immutable arena;
    bool public accept;

    constructor(Arena a) {
        arena = a;
    }

    function setAccept(bool v) external {
        accept = v;
    }

    receive() external payable {
        require(accept, "no receive");
    }

    function create(uint256 stake, bytes32 root, bytes calldata sig) external payable {
        arena.create{value: msg.value}(stake, root, address(this), sig);
    }

    function fire(uint256 id, uint256 cell, bytes calldata sig) external {
        arena.fire(id, cell, address(this), sig);
    }

    function withdraw() external {
        arena.withdraw();
    }
}

contract ArenaTest is Test {
    address constant PQC_VERIFY = 0x0000000000000000000000000000000000000a01;
    address constant PQC_KEY_STATUS = 0x0000000000000000000000000000000000000a02;

    Arena arena;
    address creator = address(0xA11CE);
    address joiner = address(0xB0B);
    bytes pk1;
    bytes pk2;

    function setUp() public {
        vm.etch(PQC_KEY_STATUS, address(new MockKeyStatus()).code);
        vm.etch(PQC_VERIFY, address(new MockVerify()).code);
        arena = new Arena();
        vm.deal(creator, 100 ether);
        vm.deal(joiner, 100 ether);
        pk1 = makePk(1);
        pk2 = makePk(2);
        configure(creator, pk1, true, 1, true, false, false);
        configure(joiner, pk2, true, 1, true, false, false);
    }

    // ---- Helpers --------------------------------------------------------

    function makePk(uint8 seed) internal pure returns (bytes memory pk) {
        pk = new bytes(2592);
        pk[0] = bytes1(seed);
    }

    function configure(address a, bytes memory pk, bool reg, uint8 alg, bool pos, bool legacy_, bool empty_)
        internal
    {
        IKeyStatusMock(PQC_KEY_STATUS).set(a, reg, alg, pk, pos, legacy_, empty_);
    }

    function sigForAt(
        bytes memory pk,
        address player,
        address contract_,
        string memory chainId_,
        string memory action,
        uint256 id,
        bytes memory params,
        uint256 n
    ) internal pure returns (bytes memory sig) {
        bytes memory prefix = abi.encodePacked("qorechain-msg-v1|", chainId_, "|arena|");
        bytes memory message = bytes.concat(prefix, abi.encode(chainId_, contract_, id, player, action, params, n));
        bytes32 h = keccak256(abi.encodePacked(pk, message));
        sig = new bytes(4627);
        assembly {
            mstore(add(sig, 0x20), h)
        }
    }

    function sigFor(bytes memory pk, address player, string memory action, uint256 id, bytes memory params, uint256 n)
        internal
        view
        returns (bytes memory)
    {
        return sigForAt(pk, player, address(arena), "qorechain-diana", action, id, params, n);
    }

    function sigCreate(bytes memory pk, address player, uint256 id, uint256 stake, bytes32 root, uint256 n)
        internal
        view
        returns (bytes memory)
    {
        return sigFor(pk, player, "create", id, abi.encode(stake, root), n);
    }

    function sigJoin(bytes memory pk, address player, uint256 id, bytes32 root, uint256 n)
        internal
        view
        returns (bytes memory)
    {
        return sigFor(pk, player, "join", id, abi.encode(root), n);
    }

    function sigFire(bytes memory pk, address player, uint256 id, uint256 cell, uint256 n)
        internal
        view
        returns (bytes memory)
    {
        return sigFor(pk, player, "fire", id, abi.encode(cell), n);
    }

    function sigReveal(
        bytes memory pk,
        address player,
        uint256 id,
        uint256 cell,
        bool hit,
        bytes32[] memory proof,
        uint256 n
    ) internal view returns (bytes memory) {
        return sigFor(pk, player, hit ? "reveal-hit" : "reveal-miss", id, abi.encode(cell, hit, proof), n);
    }

    function leaf(uint256 id, uint256 cell, bool hit, address defender) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(id, cell, hit, defender));
    }

    function node(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(a, b));
    }

    function boardLeaves(uint256 id, address defender, uint256 target)
        internal
        pure
        returns (bytes32[] memory leaves)
    {
        leaves = new bytes32[](16);
        for (uint256 c; c < 16; c++) leaves[c] = leaf(id, c, c == target, defender);
    }

    function boardRoot(bytes32[] memory leaves) internal pure returns (bytes32) {
        uint256 n = leaves.length;
        while (n > 1) {
            bytes32[] memory next = new bytes32[](n / 2);
            for (uint256 i; i < n / 2; i++) next[i] = node(leaves[2 * i], leaves[2 * i + 1]);
            leaves = next;
            n /= 2;
        }
        return leaves[0];
    }

    function proofFor(bytes32[] memory leaves, uint256 cell) internal pure returns (bytes32[] memory proof) {
        proof = new bytes32[](4);
        uint256 n = leaves.length;
        uint256 idx = cell;
        for (uint256 level; level < 4; level++) {
            proof[level] = leaves[idx ^ 1];
            bytes32[] memory next = new bytes32[](n / 2);
            for (uint256 i; i < n / 2; i++) next[i] = node(leaves[2 * i], leaves[2 * i + 1]);
            leaves = next;
            idx /= 2;
            n /= 2;
        }
    }

    function getMatch(uint256 id) internal view returns (Arena.Match memory m) {
        (bool ok, bytes memory data) =
            address(arena).staticcall(abi.encodeWithSignature("matches(uint256)", id));
        require(ok, "matches call failed");
        m = abi.decode(data, (Arena.Match));
    }

    function openMatch(uint256 id, bytes32 creatorRoot_, bytes32 joinerRoot) internal {
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, creatorRoot_, creator, sigCreate(pk1, creator, id, 1 ether, creatorRoot_, 0));
        vm.prank(joiner);
        arena.join{value: 1 ether}(id, joinerRoot, joiner, sigJoin(pk2, joiner, id, joinerRoot, 0));
    }

    function openMatch(uint256 id, bytes32 joinerRoot) internal {
        openMatch(id, keccak256("creator-board"), joinerRoot);
    }

    // ---- Every external function ----------------------------------------

    function testCreate() public {
        bytes32 root = keccak256("creator-board");
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, root, creator, sigCreate(pk1, creator, 0, 1 ether, root, 0));

        Arena.Match memory m = getMatch(0);
        assertEq(m.creator, creator);
        assertEq(m.stake, 1 ether);
        assertEq(m.creatorRoot, root);
        assertEq(uint8(m.status), uint8(Arena.Status.Waiting));
        assertEq(arena.nonce(0, creator), 1);
        assertEq(address(arena).balance, 1 ether);
    }

    function testJoin() public {
        openMatch(0, keccak256("joiner-board"));
        Arena.Match memory m = getMatch(0);
        assertEq(m.joiner, joiner);
        assertEq(uint8(m.status), uint8(Arena.Status.Active));
        assertEq(m.turn, creator);
        assertEq(arena.nonce(0, joiner), 1);
        assertEq(address(arena).balance, 2 ether);
    }

    function testFire() public {
        openMatch(0, keccak256("joiner-board"));
        vm.prank(creator);
        arena.fire(0, 7, creator, sigFire(pk1, creator, 0, 7, 1));

        assertTrue(arena.fired(0, creator, 7));
        Arena.Match memory m = getMatch(0);
        assertTrue(m.pending);
        assertEq(m.cell, 7);
        assertEq(m.turn, joiner);
        assertEq(arena.nonce(0, creator), 2);
    }

    function testRevealHitPaysFiringPlayer() public {
        bytes32[] memory leaves = boardLeaves(0, joiner, 7);
        openMatch(0, boardRoot(leaves));
        vm.prank(creator);
        arena.fire(0, 7, creator, sigFire(pk1, creator, 0, 7, 1));
        vm.prank(joiner);
        arena.reveal(0, 7, true, proofFor(leaves, 7), joiner, sigReveal(pk2, joiner, 0, 7, true, proofFor(leaves, 7), 1));

        assertEq(uint8(getMatch(0).status), uint8(Arena.Status.Finished));
        assertEq(arena.credits(creator), 2 ether);
        assertEq(address(arena).balance, 2 ether);

        vm.prank(creator);
        arena.withdraw();
        assertEq(creator.balance, 101 ether);
        assertEq(joiner.balance, 99 ether);
        assertEq(address(arena).balance, 0);
    }

    function testRevealMissPassesTurn() public {
        bytes32[] memory leaves = boardLeaves(0, joiner, 7);
        openMatch(0, boardRoot(leaves));
        vm.prank(creator);
        arena.fire(0, 8, creator, sigFire(pk1, creator, 0, 8, 1));
        vm.prank(joiner);
        arena.reveal(0, 8, false, proofFor(leaves, 8), joiner, sigReveal(pk2, joiner, 0, 8, false, proofFor(leaves, 8), 1));

        Arena.Match memory m = getMatch(0);
        assertEq(uint8(m.status), uint8(Arena.Status.Active));
        assertEq(m.turn, joiner);
        assertFalse(m.pending);
        assertEq(arena.nonce(0, joiner), 2);
        assertEq(address(arena).balance, 2 ether);
    }

    function testRolesAlternateAfterReveal() public {
        bytes32[] memory joinerLeaves = boardLeaves(0, joiner, 6);
        bytes32[] memory creatorLeaves = boardLeaves(0, creator, 9);
        openMatch(0, boardRoot(creatorLeaves), boardRoot(joinerLeaves));
        vm.prank(creator);
        arena.fire(0, 7, creator, sigFire(pk1, creator, 0, 7, 1));
        vm.prank(joiner);
        arena.reveal(0, 7, false, proofFor(joinerLeaves, 7), joiner, sigReveal(pk2, joiner, 0, 7, false, proofFor(joinerLeaves, 7), 1));
        assertEq(getMatch(0).turn, joiner);

        vm.prank(joiner);
        arena.fire(0, 8, joiner, sigFire(pk2, joiner, 0, 8, 2));
        assertEq(getMatch(0).turn, creator);
        vm.prank(creator);
        arena.reveal(0, 8, false, proofFor(creatorLeaves, 8), creator, sigReveal(pk1, creator, 0, 8, false, proofFor(creatorLeaves, 8), 2));
        assertEq(getMatch(0).turn, creator);
    }

    function testClaimTimeoutWaiting() public {
        vm.prank(creator);
        arena.create{value: 1 ether}(
            1 ether, keccak256("creator-board"), creator, sigCreate(pk1, creator, 0, 1 ether, keccak256("creator-board"), 0)
        );
        vm.warp(block.timestamp + arena.TIMEOUT() + 1);
        arena.claimTimeout(0);

        assertEq(uint8(getMatch(0).status), uint8(Arena.Status.Finished));
        assertEq(arena.credits(creator), 1 ether);
        assertEq(address(arena).balance, 1 ether);

        vm.prank(creator);
        arena.withdraw();
        assertEq(creator.balance, 100 ether);
        assertEq(address(arena).balance, 0);
    }

    function testClaimTimeoutActive() public {
        openMatch(0, keccak256("joiner-board"));
        vm.warp(block.timestamp + arena.TIMEOUT() + 1);
        arena.claimTimeout(0);

        assertEq(arena.credits(joiner), 2 ether);
        assertEq(address(arena).balance, 2 ether);

        vm.prank(joiner);
        arena.withdraw();
        assertEq(joiner.balance, 101 ether);
        assertEq(address(arena).balance, 0);
    }

    function testSettlementCreditsRejectingWinner() public {
        RejectingWinner player = new RejectingWinner(arena);
        bytes memory pk3 = makePk(3);
        configure(address(player), pk3, true, 1, true, false, false);

        bytes32[] memory leaves = boardLeaves(0, joiner, 7);
        player.create{value: 1 ether}(
            1 ether, keccak256("creator-board"), sigCreate(pk3, address(player), 0, 1 ether, keccak256("creator-board"), 0)
        );
        vm.prank(joiner);
        arena.join{value: 1 ether}(0, boardRoot(leaves), joiner, sigJoin(pk2, joiner, 0, boardRoot(leaves), 0));
        player.fire(0, 7, sigFire(pk3, address(player), 0, 7, 1));
        vm.prank(joiner);
        arena.reveal(0, 7, true, proofFor(leaves, 7), joiner, sigReveal(pk2, joiner, 0, 7, true, proofFor(leaves, 7), 1));

        assertEq(uint8(getMatch(0).status), uint8(Arena.Status.Finished));
        assertEq(arena.credits(address(player)), 2 ether);
        assertEq(address(player).balance, 0);
        assertEq(address(arena).balance, 2 ether);

        player.setAccept(true);
        player.withdraw();
        assertEq(address(player).balance, 2 ether);
        assertEq(arena.credits(address(player)), 0);
        assertEq(address(arena).balance, 0);
    }

    function testWithdrawRequiresCredits() public {
        vm.prank(creator);
        vm.expectRevert("no credits");
        arena.withdraw();
    }

    function testSignatureBindsContractPlayerAndChain() public {
        bytes32 root = keccak256("root");

        bytes memory wrongContract =
            sigForAt(pk1, creator, address(0xDEAD), "qorechain-diana", "create", 0, abi.encode(1 ether, root), 0);
        vm.prank(creator);
        vm.expectRevert("bad signature");
        arena.create{value: 1 ether}(1 ether, root, creator, wrongContract);

        bytes memory wrongChain =
            sigForAt(pk1, creator, address(arena), "wrong-chain", "create", 0, abi.encode(1 ether, root), 0);
        vm.prank(creator);
        vm.expectRevert("bad signature");
        arena.create{value: 1 ether}(1 ether, root, creator, wrongChain);

        vm.prank(creator);
        vm.expectRevert("bad signature");
        arena.create{value: 1 ether}(1 ether, root, creator, sigCreate(pk1, joiner, 0, 1 ether, root, 0));
    }

    function testSignatureBindsParams() public {
        bytes32 rootA = keccak256("rootA");
        bytes32 rootB = keccak256("rootB");
        vm.prank(creator);
        vm.expectRevert("bad signature");
        arena.create{value: 2 ether}(2 ether, rootB, creator, sigCreate(pk1, creator, 0, 1 ether, rootA, 0));
    }

    function testNoncesArePerMatchAndPlayer() public {
        bytes32 root0 = keccak256("root0");
        bytes32 root1 = keccak256("root1");
        bytes32 joinerRoot = keccak256("joinerRoot");

        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, root0, creator, sigCreate(pk1, creator, 0, 1 ether, root0, 0));
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, root1, creator, sigCreate(pk1, creator, 1, 1 ether, root1, 0));
        assertEq(arena.nonce(0, creator), 1);
        assertEq(arena.nonce(1, creator), 1);

        vm.prank(joiner);
        arena.join{value: 1 ether}(0, joinerRoot, joiner, sigJoin(pk2, joiner, 0, joinerRoot, 0));
        assertEq(arena.nonce(0, creator), 1);
        assertEq(arena.nonce(0, joiner), 1);
    }

    function testExplicitPlayerKeyLookupWithRelayer() public {
        address relayer = address(0xCAFE);
        vm.deal(relayer, 1 ether);
        bytes32 root = keccak256("root");

        vm.prank(relayer);
        arena.create{value: 1 ether}(1 ether, root, creator, sigCreate(pk1, creator, 0, 1 ether, root, 0));

        assertEq(getMatch(0).creator, creator);
        assertEq(arena.nonce(0, creator), 1);
        assertEq(arena.nonce(0, relayer), 0);
    }

    function testJoinRejectsDuplicatePubkeyHash() public {
        bytes32 creatorRoot = keccak256("creator-board");
        bytes32 joinerRoot = keccak256("joiner-board");
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, creatorRoot, creator, sigCreate(pk1, creator, 0, 1 ether, creatorRoot, 0));

        address clone = address(0xC10E);
        vm.deal(clone, 1 ether);
        configure(clone, pk1, true, 1, true, false, false);
        vm.prank(clone);
        vm.expectRevert("duplicate key");
        arena.join{value: 1 ether}(0, joinerRoot, clone, sigJoin(pk1, clone, 0, joinerRoot, 0));
    }

    // ---- Signature and precompile failures ------------------------------

    function testForgedSignatureReverts() public {
        vm.prank(creator);
        vm.expectRevert("bad signature");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), creator, new bytes(4627));
    }

    function testReplayedNonceReverts() public {
        bytes memory sig = sigCreate(pk1, creator, 0, 1 ether, keccak256("root"), 0);
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, keccak256("root"), creator, sig);

        vm.prank(creator);
        vm.expectRevert("bad signature");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), creator, sig);
    }

    function testWrongKeyReverts() public {
        bytes memory wrongPk = makePk(9);
        configure(creator, wrongPk, true, 1, true, false, false);
        vm.prank(creator);
        vm.expectRevert("bad signature");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), creator, sigCreate(pk1, creator, 0, 1 ether, keccak256("root"), 0));
    }

    function testUnregisteredKeyReverts() public {
        configure(creator, pk1, false, 1, true, false, false);
        vm.prank(creator);
        vm.expectRevert("bad pqc key");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), creator, sigCreate(pk1, creator, 0, 1 ether, keccak256("root"), 0));
    }

    function testEmptyKeyStatusDataFailsClosed() public {
        configure(creator, pk1, true, 1, true, false, true);
        vm.prank(creator);
        vm.expectRevert("empty pqcKeyStatus data");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), creator, sigCreate(pk1, creator, 0, 1 ether, keccak256("root"), 0));
    }

    function testEmptyVerifyDataFailsClosed() public {
        IVerifyMock(PQC_VERIFY).setEmpty(true);
        vm.prank(creator);
        vm.expectRevert("empty pqcVerify data");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), creator, sigCreate(pk1, creator, 0, 1 ether, keccak256("root"), 0));
    }

    function testWrongMerkleProofReverts() public {
        bytes32[] memory leaves = boardLeaves(0, joiner, 7);
        openMatch(0, boardRoot(leaves));
        vm.prank(creator);
        arena.fire(0, 7, creator, sigFire(pk1, creator, 0, 7, 1));
        vm.prank(joiner);
        vm.expectRevert("bad proof");
        arena.reveal(0, 7, false, proofFor(leaves, 7), joiner, sigReveal(pk2, joiner, 0, 7, false, proofFor(leaves, 7), 1));
    }

    function testWrongProofLengthReverts() public {
        bytes32[] memory leaves = boardLeaves(0, joiner, 7);
        openMatch(0, boardRoot(leaves));
        vm.prank(creator);
        arena.fire(0, 7, creator, sigFire(pk1, creator, 0, 7, 1));
        bytes32[] memory shortProof = new bytes32[](3);
        shortProof[0] = leaves[6];
        shortProof[1] = leaves[5];
        shortProof[2] = leaves[3];
        vm.prank(joiner);
        vm.expectRevert("bad proof length");
        arena.reveal(0, 7, false, shortProof, joiner, sigReveal(pk2, joiner, 0, 7, false, shortProof, 1));
    }

    function testCellOutOfRangeReverts() public {
        openMatch(0, keccak256("joiner-board"));
        vm.prank(creator);
        vm.expectRevert("bad cell");
        arena.fire(0, 16, creator, sigFire(pk1, creator, 0, 16, 1));
    }

    function testLegacyKeyStatusShapeAccepted() public {
        configure(creator, pk1, true, 1, true, true, false);
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, keccak256("root"), creator, sigCreate(pk1, creator, 0, 1 ether, keccak256("root"), 0));
        assertEq(arena.nonce(0, creator), 1);
    }
}
