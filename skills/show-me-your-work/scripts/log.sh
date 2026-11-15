#!/usr/bin/env bash
# Append a well-formed row to a show-me-your-work decision log (TSV).
set -euo pipefail

usage='usage: log.sh [--at <YYYY-MM-DDTHH:MM:SS[.fff]Z> | --call <n> --transcript <transcript.jsonl>] [--by <author>] <logfile> <phase> <decision> <why> <evidence> <result>'

fail() {
	printf 'log.sh: %s\n%s\n' "$1" "$usage" >&2
	exit 1
}

at=""
call=""
transcript=""
by="${SMYW_BY:-}"
while [ "$#" -gt 0 ]; do
	case "$1" in
		--at | --by | --call | --transcript) ;;
		--*) fail "$1 is not an option." ;;
		*) break ;;
	esac
	if [ "$#" -lt 2 ] || { [ "$1" != "--by" ] && [ -z "$2" ]; }; then
		fail "$1 needs a value."
	fi
	case "$1" in
		--at) at="$2" ;;
		--by) by="$2" ;;
		--call) call="$2" ;;
		--transcript) transcript="$2" ;;
	esac
	shift 2
done

from="--at $at"
if [ -n "$call" ] || [ -n "$transcript" ]; then
	if [ -n "$at" ]; then
		fail "--at and --call both set the time. Pass one of them."
	fi
	if [ -z "$transcript" ]; then
		fail "--call $call needs --transcript <transcript.jsonl> to read the call from."
	fi
	if [ -z "$call" ]; then
		fail "--transcript $transcript needs --call <n> to name the call."
	fi
	if ! [[ "$call" =~ ^[1-9][0-9]*$ ]]; then
		fail "--call $call is not a call number. Pass the number calls.js prints after #, such as --call 12."
	fi
	if [ ! -f "$transcript" ] || [ ! -r "$transcript" ]; then
		fail "--transcript $transcript is not a file it can read."
	fi
	digest="$(node "$(dirname "$0")/calls.js" "$transcript")" || exit 1
	at="$(printf '%s\n' "$digest" | awk -F'\t' -v n="#$call" '$2 == n { print $1; exit }')"
	if [ -z "$at" ]; then
		fail "--call $call is past the last call in $transcript, which has $(printf '%s' "$digest" | grep -c '' || true) calls."
	fi
	from="--call $call of $transcript has time $at, which"
fi

if [ -n "$at" ]; then
	utc='^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]+)?Z$'
	if ! [[ "$at" =~ $utc ]]; then
		fail "$from is not a UTC ISO 8601 time such as 2026-05-24T09:02:00Z."
	fi
	at="${at:0:19}Z"
	if [[ "$at" > "$(date -u +%Y-%m-%dT%H:%M:%SZ)" ]]; then
		fail "$from is in the future. Pass the time the decision was made."
	fi
fi

if [ "$#" -ne 6 ]; then
	fail "got $# arguments after the options, and it takes 6: <logfile> <phase> <decision> <why> <evidence> <result>. Quote each cell that holds spaces."
fi

logfile="$1"
shift

logdir="$(dirname "$logfile")"
if [ -n "$logdir" ] && [ "$logdir" != "." ] && [ ! -d "$logdir" ]; then
	mkdir -p "$logdir"
fi

# Use `>>` here, never `>`. A network mount can fail this test for a log
# that exists. Then the cost is one stray header line, not the rows.
if [ ! -s "$logfile" ]; then
	printf 'ts\tphase\tdecision\twhy\tevidence\tresult\tby\n' >> "$logfile"
fi

header="$(head -n 1 "$logfile" | tr -d '\r')"
case "	$header	" in
	*"	by	"*) has_by=1 ;;
	*) has_by="" ;;
esac

ts="${at:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}"
# Strip tabs/newlines/CR so cells stay on one line, and prefix any cell
# whose first char a spreadsheet would parse as a formula (=, +, -, @)
# with a single quote. The skill expects this log to be read in
# spreadsheets, so attacker-controlled evidence (PR titles, filenames,
# generated text) must not become formula execution when a reviewer
# opens the file.
clean() {
	local v
	v=$(printf '%s' "$1" | tr '\t\n\r' '   ')
	case "$v" in
		=*|+*|-*|@*) printf "'%s" "$v" ;;
		*) printf '%s' "$v" ;;
	esac
}
evidence="$4"
if [ -n "$by" ] && [ -z "$has_by" ]; then
	evidence="by $by; $evidence"
fi
row="$(printf '%s\t%s\t%s\t%s\t%s\t%s' \
	"$ts" "$(clean "$1")" "$(clean "$2")" "$(clean "$3")" "$(clean "$evidence")" "$(clean "$5")")"
if [ -n "$has_by" ]; then
	row="$row	$(clean "$by")"
fi
printf '%s\n' "$row" >> "$logfile"

if [ -z "$at" ] && tail -n 4 "$logfile" | awk -F'\t' '
	$1 !~ /^[0-9]{4}-/ { exit 1 }
	{ split(substr($1, 12, 8), t, ":"); s[NR] = t[1] * 3600 + t[2] * 60 + t[3]; d[NR] = substr($1, 1, 10) }
	END { exit !(NR == 4 && d[1] == d[4] && s[4] - s[1] <= 10) }'; then
	printf 'log.sh: 4 rows within 10 seconds. ts is the decision time: log each row when you make the call, or pass --call <n> --transcript <transcript.jsonl> (or --at <time>) with the call that made it.\n' >&2
fi
