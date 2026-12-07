# Gera os arquivos de sinônimos (public/thes/) a partir do th_pt_BR.dat do LibreOffice (MyThes, licença BSD).
# Formato: <letra>.json = {"w": {palavra: [sentidos...]}, "g": {sentido: [sinônimos...]}}
# Os sentidos de uma palavra ficam no arquivo da letra do sentido.
import json, os, sys, unicodedata, collections
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
lines = open(src, encoding='utf-8').read().split('\n')[1:]
words, groups = {}, {}
i = 0
while i < len(lines):
    l = lines[i]
    if '|' not in l: i += 1; continue
    word, n = l.rsplit('|', 1)
    try: n = int(n)
    except ValueError: i += 1; continue
    heads = []
    for j in range(1, n + 1):
        parts = lines[i + j].split('|')
        head = parts[0].split(')', 1)[-1].lower()
        syns = list(dict.fromkeys(s for s in parts[1:] if s))
        if len(syns) > 1 and head:
            prev = groups.get(head)
            groups[head] = list(dict.fromkeys((prev or []) + syns)) if prev and prev != syns else syns
            heads.append(head)
    if heads: words[word.lower()] = list(dict.fromkeys(heads))
    i += n + 1
def key(w):
    c = unicodedata.normalize('NFD', w[0])[0].lower()
    return c if 'a' <= c <= 'z' else '_'
sh = collections.defaultdict(lambda: {'w': {}, 'g': {}})
for w, h in words.items(): sh[key(w)]['w'][w] = h
for h, s in groups.items(): sh[key(h)]['g'][h] = s
for k, d in sh.items():
    json.dump(d, open(f'{out}/{k}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(words), 'palavras,', len(groups), 'sentidos,', len(sh), 'arquivos')
