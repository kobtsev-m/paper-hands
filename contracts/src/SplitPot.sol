// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice OPTIONAL sketch for Variant C if we want Solidity in the story.
/// Target: Neon EVM (an EVM that runs as a Solana program), so the pot settles on Solana.
/// Not wired into the app. The MVP itself uses plain Solana Pay transfers and needs no contract.
/// Flow: host opens a pot priced in a stablecoin, friends chip in their share, host withdraws
/// once it's full, or everyone can take their money back after the deadline.
interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

contract SplitPot {
    struct Pot {
        address host;
        IERC20 token;
        uint128 share; // amount each friend owes, in token units
        uint64 deadline;
        uint32 seats; // number of friends expected to pay
        uint32 paidCount;
        bool closed;
    }

    uint256 public nextId;
    mapping(uint256 => Pot) public pots;
    mapping(uint256 => mapping(address => bool)) public paid;

    event PotOpened(uint256 indexed id, address indexed host, address token, uint256 share, uint32 seats);
    event ChippedIn(uint256 indexed id, address indexed friend, uint256 amount);
    event Withdrawn(uint256 indexed id, uint256 amount);
    event Refunded(uint256 indexed id, address indexed friend, uint256 amount);

    error NotHost();
    error PotClosed();
    error AlreadyPaid();
    error PotFull();
    error NotFull();
    error NotExpired();
    error NothingToRefund();
    error TransferFailed();

    function open(IERC20 token, uint128 share, uint32 seats, uint64 deadline) external returns (uint256 id) {
        id = nextId++;
        pots[id] = Pot(msg.sender, token, share, deadline, seats, 0, false);
        emit PotOpened(id, msg.sender, address(token), share, seats);
    }

    function chipIn(uint256 id) external {
        Pot storage p = pots[id];
        if (p.closed) revert PotClosed();
        if (paid[id][msg.sender]) revert AlreadyPaid();
        if (p.paidCount >= p.seats) revert PotFull();
        paid[id][msg.sender] = true;
        p.paidCount++;
        if (!p.token.transferFrom(msg.sender, address(this), p.share)) revert TransferFailed();
        emit ChippedIn(id, msg.sender, p.share);
    }

    function withdraw(uint256 id) external {
        Pot storage p = pots[id];
        if (msg.sender != p.host) revert NotHost();
        if (p.closed) revert PotClosed();
        if (p.paidCount < p.seats) revert NotFull();
        p.closed = true;
        uint256 amount = uint256(p.share) * p.paidCount;
        if (!p.token.transfer(p.host, amount)) revert TransferFailed();
        emit Withdrawn(id, amount);
    }

    /// @notice After the deadline, an unfilled pot lets each friend take their share back.
    function refund(uint256 id) external {
        Pot storage p = pots[id];
        if (p.closed) revert PotClosed();
        if (block.timestamp <= p.deadline) revert NotExpired();
        if (!paid[id][msg.sender]) revert NothingToRefund();
        paid[id][msg.sender] = false;
        p.paidCount--;
        if (!p.token.transfer(msg.sender, p.share)) revert TransferFailed();
        emit Refunded(id, msg.sender, p.share);
    }
}
