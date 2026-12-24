"""Re-export the 数理统计 knowledge records from a Mnemosyne live JSON.

The first bundled copy was produced from a stale 2026-12-10 snapshot: 21 records
still pointed at screenshots / plain text even though the live Mnemosyne database
already had LaTeX versions for every record.

This script keeps the curated record IDs already used by web/data.js (so the
knowledgeBindings and methodDocuments stay valid), takes the matching live
records, and normalizes the legacy renderMode to latex when LaTeX content exists.

Usage:
  python scripts/export_mnemo_stats.py --source "C:\\...\\export_work\\xiefan_live.json"
  python scripts/export_mnemo_stats.py --source ... --all   # all 数理统计 records
"""
import argparse, datetime, json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / 'web' / 'knowledge' / 'data' / 'mathProblems.json'


def parse_args():
    p = argparse.ArgumentParser(description='Export Mnemosyne 数理统计 records for the local knowledge base.')
    p.add_argument('--source', required=True, help='Mnemosyne live JSON (xiefan_live.json)')
    p.add_argument('--out', default=str(DEFAULT_OUT), help='output mathProblems.json')
    p.add_argument('--category', default='数理统计')
    p.add_argument('--ids-from', default=None, help='keep IDs from this mathProblems.json (default: the output file if it exists)')
    p.add_argument('--all', action='store_true', help='export every record in the category instead of the curated ID set')
    return p.parse_args()


def main():
    args = parse_args()
    out = Path(args.out).resolve()
    live = json.loads(Path(args.source).read_text(encoding='utf-8'))
    all_records = live.get('mathProblems') or live.get('records') or []
    stats = [r for r in all_records if str(r.get('category')) == args.category]

    if args.all:
        selected = list(stats)
    else:
        ids_path = Path(args.ids_from).resolve() if args.ids_from else (out if out.exists() else None)
        if ids_path:
            old = json.loads(ids_path.read_text(encoding='utf-8'))
            ids = [str(r['id']) for r in old['records']]
            by_id = {str(r['id']): r for r in stats}
            for record in old['records']:
                key = str(record['id'])
                if record.get('localArticle'):
                    by_id[key] = record
                elif record.get('localReading') and key in by_id:
                    target = by_id[key]
                    suffix = record['localReading']
                    if suffix not in target['latexSolutionText']:
                        target['latexSolutionText'] += suffix
                    target['localReading'] = suffix
            missing = [i for i in ids if i not in by_id]
            if missing:
                raise SystemExit(f'live data is missing {len(missing)} curated IDs: {missing[:10]}')
            selected = [by_id[i] for i in ids]
        else:
            selected = list(stats)

    for r in selected:
        if (r.get('latexSolutionText') or '').strip():
            r['renderMode'] = 'latex'
            if not r.get('titleRenderMode'):
                r['titleRenderMode'] = 'latex'
            if not r.get('answerRenderMode'):
                r['answerRenderMode'] = 'latex'

    no_latex = [str(r.get('id')) for r in selected if not (r.get('latexSolutionText') or '').strip()]
    if no_latex:
        raise SystemExit(f'{len(no_latex)} records still have no latexSolutionText: {no_latex[:10]}')

    payload = {
        'exportedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z'),
        'source': 'Mnemosyne live export',
        'category': args.category,
        'recordType': 'mathProblems',
        'count': len(selected),
        'records': selected,
    }
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'wrote {len(selected)} records to {out}')
    print(f'category has {len(stats)} records; exported {len(selected)}')


if __name__ == '__main__':
    main()
