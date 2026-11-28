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

    function sigFor(bytes memory pk, string memory action, uint256 id, uint256 cell, uint256 n)
        internal
        pure
        returns (bytes memory sig)
    {
        bytes memory prefix = abi.encodePacked("qorechain-msg-v1|", "qorechain-diana", "|arena|");
        bytes memory message = bytes.concat(prefix, abi.encode(action, id, cell, n, "qorechain-diana"));
        bytes32 h = keccak256(abi.encodePacked(pk, message));
        sig = new bytes(4627);
        assembly {
            mstore(add(sig, 0x20), h)
        }
    }

    function leaf(uint256 id, uint256 cell, bool hit, address defender) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(id, cell, hit, defender));
    }

    function pair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a <= b ? keccak256(abi.encodePacked(a, b)) : keccak256(abi.encodePacked(b, a));
    }

    function getMatch(uint256 id) internal view returns (Arena.Match memory m) {
        (bool ok, bytes memory data) =
            address(arena).staticcall(abi.encodeWithSignature("matches(uint256)", id));
        require(ok, "matches call failed");
        m = abi.decode(data, (Arena.Match));
    }

    function openMatch(uint256 id, bytes32 joinerRoot) internal {
        bytes32 root = keccak256("creator-board");
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, root, sigFor(pk1, "create", id, 0, 0));
        vm.prank(joiner);
        arena.join{value: 1 ether}(id, joinerRoot, sigFor(pk2, "join", id, 0, 0));
    }

    // ---- Every external function ----------------------------------------

    function testCreate() public {
        bytes32 root = keccak256("creator-board");
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, root, sigFor(pk1, "create", 0, 0, 0));

        Arena.Match memory m = getMatch(0);
        assertEq(m.creator, creator);
        assertEq(m.stake, 1 ether);
        assertEq(m.creatorRoot, root);
        assertEq(uint8(m.status), uint8(Arena.Status.Waiting));
        assertEq(arena.nonce(creator), 1);
        assertEq(address(arena).balance, 1 ether);
    }

    function testJoin() public {
        openMatch(0, keccak256("joiner-board"));
        Arena.Match memory m = getMatch(0);
        assertEq(m.joiner, joiner);
        assertEq(uint8(m.status), uint8(Arena.Status.Active));
        assertEq(m.turn, creator);
        assertEq(arena.nonce(joiner), 1);
        assertEq(address(arena).balance, 2 ether);
    }

    function testFire() public {
        openMatch(0, keccak256("joiner-board"));
        vm.prank(creator);
        arena.fire(0, 7, sigFor(pk1, "fire", 0, 7, 1));

        assertTrue(arena.fired(0, creator, 7));
        Arena.Match memory m = getMatch(0);
        assertTrue(m.pending);
        assertEq(m.cell, 7);
        assertEq(m.turn, joiner);
        assertEq(arena.nonce(creator), 2);
    }

    function testRevealHitPaysFiringPlayer() public {
        bytes32 target = leaf(0, 7, true, joiner);
        openMatch(0, target);
        vm.prank(creator);
        arena.fire(0, 7, sigFor(pk1, "fire", 0, 7, 1));
        vm.prank(joiner);
        arena.reveal(0, 7, true, new bytes32[](0), sigFor(pk2, "reveal-hit", 0, 7, 1));

        assertEq(uint8(getMatch(0).status), uint8(Arena.Status.Finished));
        assertEq(creator.balance, 101 ether);
        assertEq(joiner.balance, 99 ether);
        assertEq(address(arena).balance, 0);
    }

    function testRevealMissPassesTurn() public {
        bytes32 target = leaf(0, 7, true, joiner);
        bytes32 miss = leaf(0, 8, false, joiner);
        openMatch(0, pair(target, miss));
        vm.prank(creator);
        arena.fire(0, 8, sigFor(pk1, "fire", 0, 8, 1));
        bytes32[] memory proof = new bytes32[](1);
        proof[0] = target;
        vm.prank(joiner);
        arena.reveal(0, 8, false, proof, sigFor(pk2, "reveal-miss", 0, 8, 1));

        Arena.Match memory m = getMatch(0);
        assertEq(uint8(m.status), uint8(Arena.Status.Active));
        assertEq(m.turn, creator);
        assertFalse(m.pending);
        assertEq(arena.nonce(joiner), 2);
        assertEq(address(arena).balance, 2 ether);
    }

    function testClaimTimeoutWaiting() public {
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, keccak256("creator-board"), sigFor(pk1, "create", 0, 0, 0));
        vm.warp(block.timestamp + arena.TIMEOUT() + 1);
        arena.claimTimeout(0);

        assertEq(uint8(getMatch(0).status), uint8(Arena.Status.Finished));
        assertEq(creator.balance, 100 ether);
        assertEq(address(arena).balance, 0);
    }

    function testClaimTimeoutActive() public {
        openMatch(0, keccak256("joiner-board"));
        vm.warp(block.timestamp + arena.TIMEOUT() + 1);
        arena.claimTimeout(0);

        assertEq(joiner.balance, 101 ether);
        assertEq(address(arena).balance, 0);
    }

    // ---- Signature and precompile failures ------------------------------

    function testForgedSignatureReverts() public {
        vm.prank(creator);
        vm.expectRevert("bad signature");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), new bytes(4627));
    }

    function testReplayedNonceReverts() public {
        bytes memory sig = sigFor(pk1, "create", 0, 0, 0);
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, keccak256("root"), sig);

        vm.prank(creator);
        vm.expectRevert("bad signature");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), sig);
    }

    function testWrongKeyReverts() public {
        bytes memory wrongPk = makePk(9);
        configure(creator, wrongPk, true, 1, true, false, false);
        vm.prank(creator);
        vm.expectRevert("bad signature");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), sigFor(pk1, "create", 0, 0, 0));
    }

    function testUnregisteredKeyReverts() public {
        configure(creator, pk1, false, 1, true, false, false);
        vm.prank(creator);
        vm.expectRevert("bad pqc key");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), sigFor(pk1, "create", 0, 0, 0));
    }

    function testEmptyKeyStatusDataFailsClosed() public {
        configure(creator, pk1, true, 1, true, false, true);
        vm.prank(creator);
        vm.expectRevert("empty pqcKeyStatus data");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), sigFor(pk1, "create", 0, 0, 0));
    }

    function testEmptyVerifyDataFailsClosed() public {
        IVerifyMock(PQC_VERIFY).setEmpty(true);
        vm.prank(creator);
        vm.expectRevert("empty pqcVerify data");
        arena.create{value: 1 ether}(1 ether, keccak256("root"), sigFor(pk1, "create", 0, 0, 0));
    }

    function testWrongMerkleProofReverts() public {
        openMatch(0, leaf(0, 7, true, joiner));
        vm.prank(creator);
        arena.fire(0, 7, sigFor(pk1, "fire", 0, 7, 1));
        vm.prank(joiner);
        vm.expectRevert("bad proof");
        arena.reveal(0, 7, false, new bytes32[](0), sigFor(pk2, "reveal-miss", 0, 7, 1));
    }

    function testLegacyKeyStatusShapeAccepted() public {
        configure(creator, pk1, true, 1, true, true, false);
        vm.prank(creator);
        arena.create{value: 1 ether}(1 ether, keccak256("root"), sigFor(pk1, "create", 0, 0, 0));
        assertEq(arena.nonce(creator), 1);
    }
}
