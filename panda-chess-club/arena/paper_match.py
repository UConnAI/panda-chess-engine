"""Isolated fixed-opening course match; archived moves are used only for comparison."""
import hashlib
import json
from pathlib import Path

import numpy as np

from engine.board import board_state, replay
from engine.course_evaluators import evaluator
from engine.paper_search import choose_move


SCHEDULE = json.loads((Path(__file__).resolve().parents[1] / 'data/paper_match.json').read_text())


def position(game, moves, step=False):
    if type(game) is not int or not 0 <= game < len(SCHEDULE['games']):
        raise ValueError('Unknown paper game.')
    if not isinstance(moves, list) or len(moves) > 120:
        raise ValueError('Invalid paper move history.')
    record = SCHEDULE['games'][game]
    board = replay(SCHEDULE['openings'][record['opening']] + moves)
    line = list(moves)
    san = None
    if step and len(line) < 120 and not board.is_game_over(claim_draw=True):
        white = record['white']
        player = white if board.turn else ('Material' if white == 'MLP 64' else 'MLP 64')
        score = evaluator(player)
        def centipawns(b):
            return round(score(b) * 100) if player == 'Material' else float(np.float32(score(b)) * np.float32(100))
        move = choose_move(board, centipawns, node_budget=256, max_depth=2).move
        san = board.san(move)
        line.append(move.uci())
        board.push(move)
    result = board.result(claim_draw=True)
    finished = result != '*' or len(line) == 120
    matches = None
    if finished:
        digest = hashlib.sha256(' '.join(line).encode()).hexdigest()
        matches = digest == record['digest'] and result == record['result']
    return dict(board=board_state(board), moves=line, san=san, result=result,
                finished=finished, matches=matches)
