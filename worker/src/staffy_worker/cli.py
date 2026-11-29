"""Linha de comando do worker: staffy-worker <comando>."""

import argparse
import sys
from importlib.metadata import version

from staffy_worker.config import ConfigError, load_config


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="staffy-worker")
    sub = parser.add_subparsers(dest="comando", required=True)
    sub.add_parser("version", help="mostra a versão")
    sub.add_parser("check-config", help="confere as variáveis de ambiente")
    args = parser.parse_args(argv)

    if args.comando == "version":
        print(version("staffy-worker"))
        return 0
    try:
        load_config()
    except ConfigError as erro:
        print(str(erro), file=sys.stderr)
        return 2
    print("Configuração ok.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
