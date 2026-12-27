#!/bin/sh
# Prova o corte das fraudes da equipa no BOSS Educação (migração 20270681 do appbossao) num Postgres local.
# Uso: ./repor.sh <appbossao>   (Postgres em /tmp, porta 5499; usa a réplica e os dados da contingência)
set -e
cd "$(dirname "$0")"
M="$1/supabase/migrations"; C=../contingencia
P="psql -h /tmp -p 5499 -U postgres -q -v ON_ERROR_STOP=1"
$P -c "drop database if exists edu_fraudes" -c "create database edu_fraudes" >/dev/null 2>&1
awk '/^-- =+ restaurante/{exit} {print}' "$M/20270615090000_restaurante_contingencia.sql" > /tmp/contingencia_comum.sql
$P -d edu_fraudes -f $C/00_base.sql -f 01_extra.sql -f "$M/20270212090000_educacao.sql" -f "$M/20270213090000_educacao_propinas.sql" \
  -f /tmp/contingencia_comum.sql -f "$M/20270630090000_educacao_contingencia.sql" -f "$M/20270681090000_educacao_cortar_fraudes.sql" \
  -f $C/05_dados.sql -f 10_dados.sql >/dev/null 2>/tmp/edu_fraudes_erros.txt \
  || { grep -v NOTICE /tmp/edu_fraudes_erros.txt; exit 1; }
$P -d edu_fraudes -f 20_provas.sql > /tmp/edu_fraudes_provas.txt 2>&1 || true
grep -v -E "^(DO|NOTICE:  OK.*)?$" /tmp/edu_fraudes_provas.txt | sed 's/^psql:[^ ]* //'
echo "$(grep -c 'NOTICE:  OK' /tmp/edu_fraudes_provas.txt) OK, $(grep -c 'FALHA' /tmp/edu_fraudes_provas.txt) FALHA"
