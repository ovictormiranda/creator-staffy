"""Erros do worker: definitivo (entrada inválida, não adianta tentar de novo) e da IA."""


class ErroDefinitivo(Exception):
    """A entrada não serve (sem bruto, arquivo ilegível, tipo de sessão do 08b): vai direto para ajuda."""


class ErroIA(Exception):
    """O Claude não respondeu no formato combinado depois da nova tentativa."""
