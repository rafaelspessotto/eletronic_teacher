"""Junta o motor, a aplicação e o exemplo num único ficheiro index.html.

Uso: python build.py
"""
from pathlib import Path

raiz = Path(__file__).parent
src = raiz / "src"
pagina = (src / "page.html").read_text(encoding="utf-8")
pagina = (pagina
          .replace("/*MOTOR*/", (src / "motor.js").read_text(encoding="utf-8"))
          .replace("/*EXEMPLO*/", (raiz / "exemplos" / "exemplo-dois-leds.json").read_text(encoding="utf-8").strip())
          .replace("/*PISCA*/", (raiz / "exemplos" / "pisca-pisca.json").read_text(encoding="utf-8").strip())
          .replace("/*APP*/", (src / "app.js").read_text(encoding="utf-8")))
(raiz / "index.html").write_text(pagina, encoding="utf-8")
print("index.html criado")
