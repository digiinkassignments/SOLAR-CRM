import json, pathlib, datetime, shutil, subprocess
root = pathlib.Path('/var/www/solar_crm')
ops = json.loads(pathlib.Path('/tmp/timeline-edit-deploy.json').read_text())
backup = root / 'backups' / ('timeline-edit-' + datetime.datetime.now().strftime('%Y%m%d-%H%M%S'))
contents = {}
for op in ops:
    p = root / op['file']
    contents.setdefault(p, p.read_text())
    if contents[p].count(op['old']) != 1:
        raise RuntimeError('Deployment anchor mismatch: ' + str(p))
    contents[p] = contents[p].replace(op['old'], op['new'], 1)
for p in contents:
    target = backup / p.relative_to(root)
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(p, target)
dist = root / 'solar_crm_frontend/dist'
shutil.copytree(dist, backup / 'dist')
try:
    for p, text in contents.items(): p.write_text(text)
    for p in contents:
        if p.suffix == '.js': subprocess.run(['node', '--check', str(p)], check=True)
    import os
    env = dict(os.environ, VITE_API_BASE_URL='/api')
    subprocess.run(['npm', 'run', 'build'], cwd=root / 'solar_crm_frontend', env=env, check=True)
    subprocess.run(['pm2', 'restart', 'solar-crm-backend'], check=True)
except Exception:
    for p in contents: shutil.copy2(backup / p.relative_to(root), p)
    shutil.copytree(backup / 'dist', dist, dirs_exist_ok=True)
    raise
print('BACKUP=' + str(backup))
