"""Safely sync missing MPT products (with images & EN/AR names) and compare Splash catalog without overwriting existing prices or deletions."""
import concurrent.futures, hashlib, html, json, pathlib, re, urllib.request, sys
sys.stdout.reconfigure(encoding='utf-8')

ROOT = pathlib.Path(__file__).parent
SLUGS = ['pumps','filters','filtration-systems','lighting-equipment','pool-ladders','pool-sanitization','cleaning-tools','heating-equipment','above-ground-pools','pool-accessories-fittings','pool-chemicals','upvc']

def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=45) as resp:
        return resp.read()

def plain(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', s))).strip()

def load_category(lang, slug):
    base = f'https://splash-egypt.com/{lang}/product-categories/{slug}'
    pending, visited, products = [base], set(), {}
    while pending:
        url = pending.pop(0)
        if url in visited: continue
        visited.add(url)
        try:
            content = fetch(url).decode('utf-8', errors='replace')
        except Exception as e:
            print(f'WARN fetch failed {url}: {e}', flush=True)
            continue
        for match in re.finditer(r'<a\b[^>]*class=[\'\"]inner[\'\"][^>]*href="([^"]+)"[^>]*>(.*?)</a>', content, re.S):
            link, body = match.groups()
            title = re.search(r'<h3[^>]*>(.*?)</h3>', body, re.S)
            image = re.search(r'<img[^>]*src="([^"]+)"', body)
            code = re.search(r'<span[^>]*>(.*?)</span>', body, re.S)
            if not title: continue
            key = link.split('/products/')[-1].strip('/')
            products[key] = {
                'key': key,
                'name': plain(title[1]),
                'code': plain(code[1]) if code else '',
                'imageSource': html.unescape(image[1]) if image else '',
                'source': html.unescape(link),
                'slug': slug,
            }
        for link in re.findall(r'href="([^"]*page=\d+[^"]*)"', content):
            link = html.unescape(link)
            if link.startswith('/'):
                link = 'https://splash-egypt.com' + link
            if slug in link and link not in visited and link not in pending:
                pending.append(link)
    return list(products.values())

def guess_category(name_ar, name_en, slug_map, key):
    if key in slug_map:
        return slug_map[key]
    txt = f'{name_ar} {name_en}'.lower()
    if any(k in txt for k in ['كشاف', 'luminwave', 'light', 'led', 'إضاءة', 'اضاءة']):
        return 'lighting-equipment'
    if any(k in txt for k in ['سلم', 'ladder', 'treads']):
        return 'pool-ladders'
    if any(k in txt for k in ['filtration unit', 'وحدة فلتر', 'وحدة فلترة', 'compact filtration']):
        return 'filtration-systems'
    if any(k in txt for k in ['sand filter', 'فلتر', 'filter']):
        return 'filters'
    if any(k in txt for k in ['طلمبة', 'مضخة', 'pump']):
        return 'pumps'
    if any(k in txt for k in ['اسكيمر', 'إسكيمر', 'skimmer', 'جيت', 'jet', 'درين', 'drain', 'مصب', 'مدخل']):
        return 'pool-accessories-fittings'
    if any(k in txt for k in ['فلوكيولانت', 'بروتكت', 'طحالب', 'كلور', 'اختبار', 'test kit', 'chemical', 'algae', 'flocculant']):
        return 'pool-chemicals'
    if any(k in txt for k in ['شبكة', 'تلسكوبي', 'telescopic', 'مكنسة', 'vacuum', 'خرطوم', 'hose', 'فرشاة', 'brush', 'net', 'ذراع']):
        return 'cleaning-tools'
    return 'pool-accessories-fittings'

if __name__ == '__main__':
    catalog = json.loads((ROOT / 'catalog.json').read_text(encoding='utf-8'))
    existing_by_key = {p.get('key'): p for p in catalog if p.get('key')}
    existing_by_code = {str(p.get('code', '')).strip().lower(): p for p in catalog if str(p.get('code', '')).strip()}

    print('1) Fetching Splash MPT products (AR & EN)...', flush=True)
    mpt_ar = load_category('ar', 'mpt-products')
    mpt_en = {p['key']: p for p in load_category('en', 'mpt-products')}
    print(f'   Found {len(mpt_ar)} AR MPT products, {len(mpt_en)} EN MPT products.', flush=True)

    print('2) Fetching Splash 12 categories for mapping & comparison...', flush=True)
    slug_map = {}
    splash_all = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        results = list(ex.map(lambda s: (s, load_category('ar', s)), SLUGS))
    for s, prods in results:
        for p in prods:
            slug_map[p['key']] = s
            splash_all[p['key']] = {**p, 'category': s}
    print(f'   Found {len(splash_all)} total products across 12 Splash categories.', flush=True)

    added_mpt = []
    skipped_check_valve = []
    matched_mpt = 0
    images_to_download = []

    for p in mpt_ar:
        key = p['key']
        name_ar = p['name']
        en = mpt_en.get(key)
        name_en = en['name'] if en else key.replace('-', ' ').title()
        code = p['code']
        combined = f'{name_ar} {name_en}'.lower()

        # Skip check valves per user rule
        if 'شيك بلف' in name_ar or 'check valve' in combined:
            skipped_check_valve.append((code, name_ar))
            continue

        # Check if already in catalog by key or code
        existing = existing_by_key.get(key) or (existing_by_code.get(code.lower()) if code else None)
        if existing:
            existing['brand'] = 'MPT'
            matched_mpt += 1
            continue

        cat = guess_category(name_ar, name_en, slug_map, key)
        img_src = p['imageSource']
        ext = img_src.split('.')[-1].split('?')[0].lower() if img_src and '.' in img_src else 'jpg'
        if ext not in ('jpg', 'jpeg', 'png', 'webp'):
            ext = 'jpg'
        img_path = f'assets/products/{hashlib.sha1(img_src.encode()).hexdigest()[:16]}.{ext}' if img_src else ''

        new_item = {
            'key': key,
            'name': name_ar,
            'nameEn': name_en,
            'code': code,
            'category': cat,
            'brand': 'MPT',
            'id': hashlib.sha1(key.encode()).hexdigest()[:12],
            'imageSource': img_src,
            'image': img_path,
            'source': p['source'],
            'specs': [],
            'englishSpecsVerified': False,
        }
        catalog.append(new_item)
        existing_by_key[key] = new_item
        added_mpt.append((cat, code, name_ar))
        if img_src and img_path:
            images_to_download.append((img_src, img_path))

    # Download missing MPT images
    (ROOT / 'assets/products').mkdir(parents=True, exist_ok=True)
    img_errors = []
    def dl(pair):
        url, path = pair
        target = ROOT / path
        if not target.exists():
            target.write_bytes(fetch(url))
        return path
    if images_to_download:
        print(f'3) Downloading {len(images_to_download)} MPT product images...', flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
            futs = {ex.submit(dl, pair): pair for pair in images_to_download}
            for fut in concurrent.futures.as_completed(futs):
                try:
                    fut.result()
                except Exception as e:
                    img_errors.append({'url': futs[fut][0], 'error': str(e)})

    # Save updated catalog.json
    (ROOT / 'catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding='utf-8')

    # Save comparison report (Splash products not currently in catalog.json)
    missing_non_mpt = []
    for key, p in splash_all.items():
        if key not in existing_by_key:
            c = str(p.get('code', '')).strip().lower()
            if not c or c not in existing_by_code:
                missing_non_mpt.append({
                    'category': p['category'],
                    'code': p['code'],
                    'name': p['name'],
                    'source': p['source'],
                })

    report = {
        'catalog_total_after': len(catalog),
        'mpt_matched_existing': matched_mpt,
        'mpt_added_new': len(added_mpt),
        'mpt_skipped_check_valves': skipped_check_valve,
        'mpt_image_errors': img_errors,
        'splash_total': len(splash_all),
        'splash_missing_from_catalog': missing_non_mpt,
    }
    (ROOT / 'reference').mkdir(exist_ok=True)
    (ROOT / 'reference/splash-comparison.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')

    print('\n=== SYNC SUMMARY ===')
    print(f'Catalog total AFTER: {len(catalog)}')
    print(f'MPT matched existing: {matched_mpt}')
    print(f'MPT added NEW: {len(added_mpt)}')
    for cat, code, name in added_mpt:
        print(f'  + [{cat}] {code} | {name}')
    print(f'MPT skipped (check valves): {len(skipped_check_valve)}')
    print(f'Image download errors: {len(img_errors)}')
    print(f'Other Splash products not in catalog (saved to reference/splash-comparison.json): {len(missing_non_mpt)}')
