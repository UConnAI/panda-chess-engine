"""Deterministic, shallow alpha-beta search shared by every evaluator."""
from dataclasses import dataclass
from time import perf_counter

import chess
import numpy as np

MATE_CP = 100_000.0


def terminal_score(board, claim_draw=True):
    """White-relative terminal utility with the same draw policy as the game."""
    outcome = board.outcome(claim_draw=claim_draw)
    if outcome is None:
        return None
    return 0.0 if outcome.winner is None else (MATE_CP if outcome.winner else -MATE_CP)


def ordered_moves(board):
    # This ordering is independent of the learned model. UCI breaks ties.
    return sorted(board.legal_moves,
                  key=lambda m: (-int(board.is_capture(m)), -int(m.promotion or 0), m.uci()))


@dataclass
class SearchResult:
    move: chess.Move | None
    score_cp: float
    nodes: int
    completed_depth: int
    elapsed_seconds: float
    budget_exhausted: bool


class _BudgetReached(Exception):
    pass


def choose_move(board, evaluator, node_budget=256, max_depth=2):
    """Keep the last fully completed iteration when a cumulative budget runs out.

    Every visited child consumes one node, including terminal children. The
    caller's board and move history are restored even if the budget interrupts
    a search. Equal budgets can yield different completed depths and actual
    node counts; both are recorded rather than treating them as fixed depth.
    """
    if node_budget < 64 or not 1 <= max_depth <= 4:
        raise ValueError("node_budget must be at least 64; depth must be 1..4")
    start = perf_counter()
    terminal = terminal_score(board)
    if terminal is not None:
        return SearchResult(None, terminal, 0, 0, perf_counter() - start, False)
    moves = ordered_moves(board)
    nodes = 0
    best_move = moves[0]
    best_score = evaluator(board)
    completed_depth = 0
    exhausted = False

    def visit(depth, alpha, beta):
        nonlocal nodes
        if nodes >= node_budget:
            raise _BudgetReached()
        nodes += 1
        score = terminal_score(board)
        if score is not None:
            return score
        if depth == 0:
            return float(np.clip(evaluator(board), -MATE_CP / 2, MATE_CP / 2))
        maximize = board.turn == chess.WHITE
        value = -np.inf if maximize else np.inf
        for move in ordered_moves(board):
            board.push(move)
            try:
                child = visit(depth - 1, alpha, beta)
            finally:
                board.pop()
            value = max(value, child) if maximize else min(value, child)
            if maximize:
                alpha = max(alpha, value)
            else:
                beta = min(beta, value)
            if beta <= alpha:
                break
        return value

    for depth in range(1, max_depth + 1):
        candidate = moves[0]
        maximize = board.turn == chess.WHITE
        value = -np.inf if maximize else np.inf
        alpha, beta = -np.inf, np.inf
        try:
            for move in moves:
                board.push(move)
                try:
                    score = visit(depth - 1, alpha, beta)
                finally:
                    board.pop()
                if (maximize and score > value) or (not maximize and score < value):
                    candidate, value = move, score
                if maximize:
                    alpha = max(alpha, value)
                else:
                    beta = min(beta, value)
        except _BudgetReached:
            exhausted = True
            break
        best_move, best_score, completed_depth = candidate, value, depth
    return SearchResult(best_move, float(best_score), nodes, completed_depth,
                        perf_counter() - start, exhausted)
