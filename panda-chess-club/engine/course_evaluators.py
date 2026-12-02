"""Frozen CSE 4820 evaluators. Arena search expects White-relative pawn units."""
from functools import lru_cache
from pathlib import Path

import numpy as np

from .board import chess
from .evaluation import material


CHECKPOINTS = {
    "Material": None,
    "Training mean": "mean_n40000",
    "Ridge": "ridge_n40000_a10p0",
    "MLP 16": "mlp16_n40000_lr0p001",
    "MLP 64": "mlp64_n40000_lr0p001",
    "MLP 64 + 32": "mlp64_32_n40000_lr0p003",
}


def encode(board):
    features = np.zeros(781, dtype=np.float32)
    for square, piece in board.piece_map().items():
        plane = piece.piece_type - 1 + (0 if piece.color else 6)
        features[64 * plane + square] = 1
    features[768] = board.turn
    features[769:773] = (
        board.has_kingside_castling_rights(chess.WHITE),
        board.has_queenside_castling_rights(chess.WHITE),
        board.has_kingside_castling_rights(chess.BLACK),
        board.has_queenside_castling_rights(chess.BLACK),
    )
    if board.ep_square is not None:
        features[773 + chess.square_file(board.ep_square)] = 1
    return features


@lru_cache(maxsize=len(CHECKPOINTS))
def evaluator(name):
    if name == "Material":
        return material
    folder = Path(__file__).resolve().parents[1] / "data" / "course_evaluators"
    with np.load(folder / (CHECKPOINTS[name] + ".npz"), allow_pickle=False) as saved:
        kind = str(saved["kind"])
        if kind == "mean":
            mean = float(saved["value_cp"]) / 100
            return lambda board: mean
        if kind == "ridge":
            weights, bias = saved["weights"], float(saved["bias"])
            return lambda board: float(encode(board) @ weights + bias)
        if kind != "mlp":
            raise ValueError(f"Unsupported checkpoint type: {kind}")
        layers = [(saved[f"weight_{i}"], saved[f"bias_{i}"])
                  for i in range(int(saved["layer_count"]))]

    def predict(board):
        activation = encode(board)
        for weights, bias in layers[:-1]:
            activation = np.maximum(activation @ weights + bias, 0)
        weights, bias = layers[-1]
        return (activation @ weights + bias).item()

    return predict
