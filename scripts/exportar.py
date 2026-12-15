#!/usr/bin/env python3
"""Gera versões derivadas do acervo para download e reúso.

Lê data/iniciativas.json e escreve, na mesma pasta:

    pontos.geojson   geometria de pontos, para QGIS, R, GeoPandas
    acervo.csv       tabela plana, para planilha

Uso:
    python3 scripts/exportar.py
"""

import csv
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BASE = RAIZ / "data" / "iniciativas.json"

CAMPOS_CSV = [
    "slug", "nome", "nome_completo", "tipo", "endereco", "cep",
    "regional", "latitude", "longitude", "precisao", "funcionamento", "resumo",
]


def main() -> None:
    dados = json.loads(BASE.read_text(encoding="utf-8"))
    rotulos = {t["id"]: t["rotulo"] for t in dados["tipos"]}
    iniciativas = dados["iniciativas"]

    feicoes = []
    for i in iniciativas:
        lon, lat = i["coordenadas"]
        feicoes.append({
            "type": "Feature",
            "properties": {
                "slug": i["slug"],
                "nome": i["nome"],
                "tipo": rotulos.get(i["tipo"], i["tipo"]),
                "endereco": i.get("endereco", ""),
                "regional": i.get("regional", ""),
                "precisao": i.get("precisao", ""),
            },
            "geometry": {"type": "Point", "coordinates": [lon, lat]},
        })

    destino_geo = RAIZ / "data" / "pontos.geojson"
    destino_geo.write_text(
        json.dumps({"type": "FeatureCollection", "name": "iniciativas",
                    "features": feicoes}, ensure_ascii=False, indent=2),
        encoding="utf-8")

    destino_csv = RAIZ / "data" / "acervo.csv"
    with open(destino_csv, "w", newline="", encoding="utf-8") as arquivo:
        escritor = csv.DictWriter(arquivo, fieldnames=CAMPOS_CSV)
        escritor.writeheader()
        for i in iniciativas:
            lon, lat = i["coordenadas"]
            escritor.writerow({
                "slug": i["slug"],
                "nome": i["nome"],
                "nome_completo": i.get("nome_completo", ""),
                "tipo": rotulos.get(i["tipo"], i["tipo"]),
                "endereco": i.get("endereco", ""),
                "cep": i.get("cep", ""),
                "regional": i.get("regional", ""),
                "latitude": lat,
                "longitude": lon,
                "precisao": i.get("precisao", ""),
                "funcionamento": i.get("funcionamento", ""),
                "resumo": i.get("resumo", ""),
            })

    sem_descricao = [i["nome"] for i in iniciativas if not i.get("descricao")]
    print(f"{len(feicoes)} iniciativas exportadas")
    print(f"  {destino_geo.relative_to(RAIZ)}")
    print(f"  {destino_csv.relative_to(RAIZ)}")
    if sem_descricao:
        print("\nFichas ainda sem descrição:")
        for nome in sem_descricao:
            print(f"  · {nome}")


if __name__ == "__main__":
    main()
