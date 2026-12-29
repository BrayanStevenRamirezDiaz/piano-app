"""Arranca Transkun con el PyTorch actual."""
import torch

if not hasattr(torch.jit, 'script'):
    # PyTorch 2.16 dejó de publicar torch.jit.script, que Transkun usa solo para acelerar.
    # Sin compilar, el cálculo es el mismo.
    torch.jit.script = lambda funcion, *args, **kwargs: funcion

from transkun.transcribe import main

main()
