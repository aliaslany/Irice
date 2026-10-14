#!/usr/bin/env python3
"""Run an argv with the existing service env, without shell expansion or logging secrets."""
import os
import shlex
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit, parse_qs


def read_environment(path):
    values = {}
    for line in Path(path).read_text().splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('export '):
            line = line[7:]
        key, separator, raw = line.partition('=')
        if not separator or not key.replace('_', 'a').isalnum() or key[0].isdigit():
            raise ValueError('Unsupported environment-file assignment')
        values[key] = ' '.join(shlex.split(raw, comments=False, posix=True))
    return values


def main():
    env = os.environ.copy()
    env.update(read_environment(sys.argv[1]))
    argv = sys.argv[2:]
    if not argv:
        raise ValueError('Missing command')
    if argv[0] == '--database-dump':
        url = urlsplit(env['DATABASE_URL'])
        if url.scheme not in ('postgres', 'postgresql'):
            raise ValueError('PostgreSQL DATABASE_URL required')
        env.update({
            'PGHOST': url.hostname or '127.0.0.1',
            'PGPORT': str(url.port or 5432),
            'PGDATABASE': unquote(url.path.lstrip('/')),
            'PGUSER': unquote(url.username or ''),
            'PGPASSWORD': unquote(url.password or ''),
        })
        sslmode = parse_qs(url.query).get('sslmode')
        if sslmode:
            env['PGSSLMODE'] = sslmode[0]
        argv = ['pg_dump', '--format=custom', '--file', argv[1]]
    os.execvpe(argv[0], argv, env)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, IndexError, OSError):
        sys.exit('Cannot run command: check environment-file format and command availability.')
