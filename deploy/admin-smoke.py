#!/usr/bin/env python3
"""Read-only authenticated smoke checks; uses existing ADMIN_TOKEN without printing it."""
import http.cookiejar
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

origin = os.environ['SITE_URL'].rstrip('/')
base = os.environ.get('ADMIN_SMOKE_BASE_URL', 'http://127.0.0.1:3000').rstrip('/')
target = urllib.parse.urlsplit(base)
if target.scheme != 'http' or target.hostname not in ('127.0.0.1', 'localhost'):
    sys.exit('Admin smoke checks require a loopback HTTP URL.')
jar = http.cookiejar.CookieJar()
client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def call(path, body=None):
    req = urllib.request.Request(base + path)
    if body is not None:
        req.data = json.dumps(body).encode()
        req.add_header('Content-Type', 'application/json')
        req.add_header('Origin', origin)
    with client.open(req, timeout=20) as response:
        return json.load(response)


try:
    try:
        call('/api/admin/session')
        raise RuntimeError('Anonymous session unexpectedly allowed')
    except urllib.error.HTTPError as error:
        if error.code != 401:
            raise RuntimeError('Anonymous session check failed')
    call('/api/admin/login', {'token': os.environ['ADMIN_TOKEN']})
    # HTTPS-configured cookies must stay Secure. The local probe can attach
    # that cookie directly over loopback; production browser behavior is unchanged.
    cookie = '; '.join(f'{item.name}={item.value}' for item in jar)
    if not cookie:
        raise RuntimeError('Login did not issue a cookie')
    client.addheaders = [('Cookie', cookie)]
    identity = call('/api/admin/session')['data']
    if identity.get('role') != 'admin':
        raise RuntimeError('Bootstrap login role is incorrect')
    for resource in ['varieties', 'lots', 'orders', 'payments', 'reviews', 'returns', 'users', 'auditLogs']:
        result = call('/api/admin/' + resource + '?page=1&perPage=1')
        if not isinstance(result.get('data'), list) or not isinstance(result.get('total'), int):
            raise RuntimeError('Unexpected list response')
    call('/api/admin/dashboard')
    call('/api/admin/logout', {})
    print('Admin authentication and read-only API checks passed.')
except Exception:
    sys.exit('Admin smoke check failed; inspect service logs without sharing credentials.')
