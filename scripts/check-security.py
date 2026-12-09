"""Run opt-in read-only security tests with the authorized local session. Never print credentials."""
import os, re, subprocess
from pathlib import Path
config = Path('.env').read_text()
env = os.environ.copy()
for field, target in [('VITE_SUPABASE_URL', 'SECURITY_CHECK_URL'), ('VITE_SUPABASE_PUBLISHABLE_KEY', 'SECURITY_CHECK_KEY')]:
    match = re.search(r'^'+field+r'\s*=\s*[\"\']?([^\"\'\n]+)', config, re.M)
    if not match:
        raise RuntimeError('Missing public application configuration')
    env[target] = match.group(1).strip()
env['SECURITY_CHECK_SESSION'] = str(Path.home()/'.cache/lovable-auth/session.json')
raise SystemExit(subprocess.call(['bun','test','src/lib/security-access.test.ts'], env=env))
