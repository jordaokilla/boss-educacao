#!/bin/sh
# Volta a criar a base local «edu» e corre as provas. Uso: ./repor.sh <appbossao>   (Postgres em /tmp, porta 5499)
set -e
cd "$(dirname "$0")"
M="$1/supabase/migrations"
P="psql -h /tmp -p 5499 -U postgres -q -v ON_ERROR_STOP=1"
$P -c "drop database if exists edu" -c "create database edu" >/dev/null 2>&1
awk '/^-- =+ restaurante/{exit} {print}' "$M/20270615090000_restaurante_contingencia.sql" > /tmp/contingencia_comum.sql
$P -d edu -f 00_base.sql -f "$M/20270212090000_educacao.sql" -f "$M/20270213090000_educacao_propinas.sql" \
  -f /tmp/contingencia_comum.sql -f "$M/20270630090000_educacao_contingencia.sql" -f 05_dados.sql >/dev/null 2>/tmp/edu_erros.txt \
  || { grep -v NOTICE /tmp/edu_erros.txt; exit 1; }
[ -n "$SEM_PROVAS" ] && exit 0
$P -d edu -f 10_provas.sql 2>&1 | grep -v -E "^(NOTICE|DO)" | sed 's/^psql:[^ ]* //'
