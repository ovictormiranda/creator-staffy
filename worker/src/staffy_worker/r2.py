"""R2 (API S3) pelo boto3: baixar brutos e subir finais e capas."""

from pathlib import Path

import boto3
from botocore.config import Config


class R2:
    def __init__(self, conta: str, chave_id: str, segredo: str, bucket: str, cliente=None):
        self.bucket = bucket
        self.s3 = cliente or boto3.client(
            "s3",
            endpoint_url=f"https://{conta}.r2.cloudflarestorage.com",
            aws_access_key_id=chave_id,
            aws_secret_access_key=segredo,
            region_name="auto",
            config=Config(retries={"max_attempts": 5}),
        )

    def baixar(self, chave: str, destino: Path) -> Path:
        destino.parent.mkdir(parents=True, exist_ok=True)
        tmp = destino.with_suffix(destino.suffix + ".parcial")
        self.s3.download_file(self.bucket, chave, str(tmp))
        tmp.replace(destino)
        return destino

    def subir(self, origem: Path, chave: str, tipo: str) -> None:
        self.s3.upload_file(str(origem), self.bucket, chave, ExtraArgs={"ContentType": tipo})
