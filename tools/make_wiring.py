"""넓게 꽂는 빵판 배선도 (A·B·C). SVG를 만들고 HTML로 감싼다.

빵판은 세로로 놓는다: 줄 번호 1이 위, 열 a~e | 가운데 홈 | f~j, 양옆에 +/− 전원 레일.
Pico 2 W는 USB를 위로 하고 1~20줄에 꽂는다 (왼쪽 핀 = c열, 오른쪽 핀 = h열).
물리 핀 n(1~20)은 n번 줄 c열, 물리 핀 n(21~40)은 (41-n)번 줄 h열.
"""
import html, json, sys

P = 20                      # 구멍 간격(px)
BX, BY = 560, 190           # 빵판 왼쪽 위
COLS = {}
for i, c in enumerate('abcde'):
    COLS[c] = BX + 70 + i * P
for i, c in enumerate('fghij'):
    COLS[c] = BX + 70 + 5 * P + 40 + i * P
# 실제 빵판과 같게: 왼쪽은 바깥 −(파랑) · 안쪽 +(빨강), 오른쪽은 안쪽 − · 바깥 +
RAIL = {'L-': BX + 14, 'L+': BX + 36, 'R-': COLS['j'] + 34, 'R+': COLS['j'] + 56}
ROWS = 60
SPLIT = 30          # 전원 레일이 30줄과 31줄 사이에서 끊긴다
W, H = 1700, BY + ROWS * P + 120

def X(col): return COLS[col] if col in COLS else RAIL[col]
def Y(row): return BY + (row - 1) * P
def pico_hole(pin):
    return ('c', pin) if pin <= 20 else ('h', 41 - pin)

PICO_LEFT = {1: 'GP0', 2: 'GP1', 3: 'GND', 4: 'GP2', 5: 'GP3', 6: 'GP4', 7: 'GP5', 8: 'GND', 9: 'GP6', 10: 'GP7',
             11: 'GP8', 12: 'GP9', 13: 'GND', 14: 'GP10', 15: 'GP11', 16: 'GP12', 17: 'GP13', 18: 'GND', 19: 'GP14', 20: 'GP15'}
PICO_RIGHT = {40: 'VBUS', 39: 'VSYS', 38: 'GND', 37: '3V3_EN', 36: '3V3', 35: 'VREF', 34: 'GP28', 33: 'AGND', 32: 'GP27',
              31: 'GP26', 30: 'RUN', 29: 'GP22', 28: 'GND', 27: 'GP21', 26: 'GP20', 25: 'GP19', 24: 'GP18', 23: 'GND',
              22: 'GP17', 21: 'GP16'}

COLOR = {'gnd': '#1f2937', 'pwr': '#dc2626', 'sig': '#2563eb', 'uart_tx': '#059669', 'uart_rx': '#d97706',
         'spi': '#7c3aed', 'joy': '#0891b2', 'pot': '#c026d3', 'led': '#ea580c', 'btn': '#16a34a'}

class Svg:
    def __init__(self):
        self.parts = []
    def add(self, s): self.parts.append(s)
    def text(self, x, y, s, size=14, fill='#1f2937', anchor='start', weight=400, extra=''):
        self.add(f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}" {extra}>{html.escape(str(s))}</text>')

def breadboard(svg, used_pins):
    top, bottom = Y(1) - 22, Y(ROWS) + 22
    svg.add(f'<rect x="{BX}" y="{top - 8}" width="{RAIL["R+"] - BX + 14}" height="{bottom - top + 16}" rx="14" fill="#f4f1ea" stroke="#d6d0c4"/>')
    # 가운데 홈
    gx = (COLS['e'] + COLS['f']) / 2
    svg.add(f'<rect x="{gx - 9}" y="{top}" width="18" height="{bottom - top}" rx="4" fill="#e3ddd0"/>')
    # 레일
    for key, color in (('L+', '#dc2626'), ('L-', '#2563eb'), ('R-', '#2563eb'), ('R+', '#dc2626')):
        x = RAIL[key]
        lx = x + (-9 if '-' in key else 9)
        svg.add(f'<rect x="{x - 8}" y="{top}" width="16" height="{bottom - top}" rx="4" fill="{color}" opacity=".08"/>')
        mid = (Y(SPLIT) + Y(SPLIT + 1)) / 2
        svg.add(f'<line x1="{lx}" y1="{top}" x2="{lx}" y2="{mid - 7}" stroke="{color}" stroke-width="2" opacity=".7"/>')
        svg.add(f'<line x1="{lx}" y1="{mid + 7}" x2="{lx}" y2="{bottom}" stroke="{color}" stroke-width="2" opacity=".7"/>')
        svg.add(f'<line x1="{x - 8}" y1="{mid}" x2="{x + 8}" y2="{mid}" stroke="#a8a29e" stroke-width="3"/>')
        svg.text(x, top - 14, '+' if '+' in key else '−', 16, color, 'middle', 700)
        for r in range(1, ROWS + 1):
            if r % 6 == 0 or r in (SPLIT, SPLIT + 1): continue
            svg.add(f'<rect x="{x - 3.5}" y="{Y(r) - 3.5}" width="7" height="7" rx="1.5" fill="#b9b2a4"/>')
    # 열 이름 · 줄 번호
    for c, x in COLS.items():
        svg.text(x, top - 12, c, 12, '#8a8172', 'middle')
        svg.text(x, bottom + 22, c, 12, '#8a8172', 'middle')
    for r in range(1, ROWS + 1):
        if r == 1 or r % 5 == 0:
            svg.text(COLS['a'] - 22, Y(r) + 4, r, 11, '#8a8172', 'end')
            svg.text(COLS['j'] + 22, Y(r) + 4, r, 11, '#8a8172', 'start')
        for c, x in COLS.items():
            svg.add(f'<rect x="{x - 3.5}" y="{Y(r) - 3.5}" width="7" height="7" rx="1.5" fill="#b9b2a4"/>')

def pico(svg, name, used):
    x1, x2 = COLS['c'] - 16, COLS['h'] + 16
    y1, y2 = Y(1) - 30, Y(20) + 16
    svg.add(f'<rect x="{x1}" y="{y1}" width="{x2 - x1}" height="{y2 - y1}" rx="10" fill="#14532d" stroke="#0b3a1f" stroke-width="2" opacity=".96"/>')
    svg.add(f'<rect x="{(x1 + x2) / 2 - 24}" y="{y1 - 22}" width="48" height="30" rx="5" fill="#cbd5e1" stroke="#64748b"/>')
    svg.text((x1 + x2) / 2, y1 - 2, 'USB', 11, '#334155', 'middle', 700)
    svg.add(f'<rect x="{(x1 + x2) / 2 - 95}" y="{y1 - 68}" width="190" height="34" rx="17" fill="#14532d"/>')
    svg.text((x1 + x2) / 2, y1 - 45, f'{name} · Pico 2 W', 16, '#fde68a', 'middle', 800)
    for pin in range(1, 41):
        col, row = pico_hole(pin)
        on = pin in used
        svg.add(f'<circle cx="{X(col)}" cy="{Y(row)}" r="{5.5 if on else 4}" fill="{"#fde047" if on else "#94a3b8"}" stroke="#0b3a1f"/>')
        label = f'{pin} {PICO_LEFT[pin]}' if pin <= 20 else f'{PICO_RIGHT[pin]} {pin}'
        tx = X(col) + 10 if pin <= 20 else X(col) - 10
        svg.text(tx, Y(row) + 4, label, 10.5, '#fef9c3' if on else '#86efac', 'start' if pin <= 20 else 'end', 700 if on else 400)

def wire(svg, a, b, color, bend=0.0, width=5):
    (x1, y1), (x2, y2) = a, b
    mx = (x1 + x2) / 2 + bend
    path = f'M{x1},{y1} C{mx},{y1} {mx},{y2} {x2},{y2}' if abs(y2 - y1) > 4 else f'M{x1},{y1} L{x2},{y2}'
    svg.add(f'<path d="{path}" fill="none" stroke="#00000022" stroke-width="{width + 3}" stroke-linecap="round"/>')
    svg.add(f'<path d="{path}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round"/>')
    for (x, y) in (a, b):
        svg.add(f'<circle cx="{x}" cy="{y}" r="4" fill="{color}" stroke="#fff" stroke-width="1.5"/>')

def hole(col, row): return (X(col), Y(row))

def tag(svg, x, y, lines, color, anchor='end', w=250):
    h = 18 + 20 * len(lines)
    rx = x - w if anchor == 'end' else x
    svg.add(f'<rect x="{rx}" y="{y - 16}" width="{w}" height="{h}" rx="10" fill="#fff" stroke="{color}" stroke-width="2.5"/>')
    for i, (s, bold) in enumerate(lines):
        svg.text(rx + 14, y + 6 + i * 20, s, 14 if bold else 13, color if bold else '#334155', 'start', 800 if bold else 400)
    return (rx + (w if anchor == 'start' and False else (w if anchor == 'end' else 0)), y + h / 2 - 16)

def resistor(svg, col, r1, r2):
    x, y1, y2 = X(col), Y(r1), Y(r2)
    svg.add(f'<line x1="{x}" y1="{y1}" x2="{x}" y2="{y2}" stroke="#9ca3af" stroke-width="3"/>')
    cy = (y1 + y2) / 2
    svg.add(f'<rect x="{x - 9}" y="{cy - 22}" width="18" height="44" rx="7" fill="#e8cfa0" stroke="#a37b45"/>')
    for i, c in enumerate(('#f97316', '#f97316', '#92400e')):
        svg.add(f'<rect x="{x - 9}" y="{cy - 14 + i * 9}" width="18" height="4" fill="{c}"/>')
    svg.text(x - 16, cy + 4, '220~330Ω', 12, '#92400e', 'end', 700)

def led(svg, col, r_plus, r_minus):
    x, y1, y2 = X(col), Y(r_plus), Y(r_minus)
    svg.add(f'<line x1="{x}" y1="{y1}" x2="{x}" y2="{y2}" stroke="#9ca3af" stroke-width="3"/>')
    svg.add(f'<circle cx="{x + 14}" cy="{(y1 + y2) / 2}" r="13" fill="#fb923c" stroke="#c2410c" stroke-width="2"/>')
    svg.add(f'<line x1="{x}" y1="{y1}" x2="{x + 8}" y2="{y1}" stroke="#9ca3af" stroke-width="3"/>')
    svg.add(f'<line x1="{x}" y1="{y2}" x2="{x + 8}" y2="{y2}" stroke="#9ca3af" stroke-width="3"/>')
    svg.text(x + 32, y1 + 4, '+ 긴 다리', 12, '#c2410c', 'start', 700)
    svg.text(x + 32, y2 + 6, '− 짧은 다리', 12, '#334155', 'start', 700)

def button(svg, r1, r2):
    # 큰 버튼: 가운데 홈 양쪽으로 두 칸씩 덮는다 (다리 = d·g열, r1·r2줄)
    xd, xg = X('d'), X('g')
    y1, y2 = Y(r1), Y(r2)
    svg.add(f'<rect x="{xd - 12}" y="{y1 - 14}" width="{xg - xd + 24}" height="{y2 - y1 + 28}" rx="8" fill="#334155" stroke="#0f172a"/>')
    svg.add(f'<circle cx="{(xd + xg) / 2}" cy="{(y1 + y2) / 2}" r="19" fill="#2563eb" stroke="#1e3a8a" stroke-width="2"/>')
    for (x, y) in ((xd, y1), (xg, y1), (xd, y2), (xg, y2)):
        svg.add(f'<circle cx="{x}" cy="{y}" r="5" fill="#fde68a" stroke="#0f172a"/>')
    svg.text((xd + xg) / 2, y2 + 36, '버튼: 홈 양쪽 두 칸씩 · 대각선 다리 사용', 12, '#16a34a', 'middle', 700)

def pot(svg, col, rows):
    x = X(col)
    ys = [Y(r) for r in rows]
    cy = (ys[0] + ys[-1]) / 2
    svg.add(f'<rect x="{x - 62}" y="{ys[0] - 14}" width="54" height="{ys[-1] - ys[0] + 28}" rx="8" fill="#1e3a8a" stroke="#172554"/>')
    svg.add(f'<circle cx="{x - 35}" cy="{cy}" r="17" fill="#cbd5e1" stroke="#475569" stroke-width="2"/>')
    svg.add(f'<line x1="{x - 35}" y1="{cy}" x2="{x - 35}" y2="{cy - 14}" stroke="#334155" stroke-width="4" stroke-linecap="round"/>')
    for y in ys:
        svg.add(f'<line x1="{x - 10}" y1="{y}" x2="{x}" y2="{y}" stroke="#9ca3af" stroke-width="3"/>')
    svg.text(x - 35, ys[-1] + 34, '가변저항 B10K', 12, '#c026d3', 'middle', 700)

def out_label(svg, row, idx, text, color):
    y = BY - 6 + idx * 40
    x = BX - 60
    wire(svg, hole('a', row), (x, y), color, bend=-20)
    svg.add(f'<rect x="{x - 250}" y="{y - 15}" width="244" height="30" rx="15" fill="#fff" stroke="{color}" stroke-width="2.5"/>')
    svg.text(x - 128, y + 5, text, 13.5, '#1f2937', 'middle', 700)

def rail_bridge(svg, kind, row):
    a, b = ('R-', 'L-') if kind == '-' else ('R+', 'L+')
    wire(svg, (RAIL[a], Y(row)), (RAIL[b], Y(row)), COLOR['gnd'] if kind == '-' else COLOR['pwr'], width=4)
    svg.text((RAIL[a] + RAIL[b]) / 2, Y(row) + 22, f'양쪽 {"−" if kind == "-" else "+"} 레일 잇기', 12, '#334155', 'middle', 700)

def split_bridge(svg, key, r1=SPLIT - 1, r2=SPLIT + 2, out=None, label=None):
    x = RAIL[key]
    color = COLOR['pwr'] if '+' in key else COLOR['gnd']
    a, b = (x, Y(r1)), (x, Y(r2))
    if out is None:
        out = -26 if key.startswith('L') else 26
    if label:
        svg.text(x + out + 8, (Y(r1) + Y(r2)) / 2 + 5, label, 12.5, color, 'start', 800)
    path = f'M{a[0]},{a[1]} C{x + out},{a[1]} {x + out},{b[1]} {b[0]},{b[1]}'
    svg.add(f'<path d="{path}" fill="none" stroke="#00000022" stroke-width="7" stroke-linecap="round"/>')
    svg.add(f'<path d="{path}" fill="none" stroke="{color}" stroke-width="4" stroke-linecap="round"/>')
    for pt in (a, b):
        svg.add(f'<circle cx="{pt[0]}" cy="{pt[1]}" r="4" fill="{color}" stroke="#fff" stroke-width="1.5"/>')

def split_note(svg, dx=0, text='← 레일이 여기서 끊김: 짧은 선으로 위·아래 잇기'):
    mid = (Y(SPLIT) + Y(SPLIT + 1)) / 2
    svg.text(RAIL['R+'] + 24 + dx, mid + 5, text, 12.5, '#b91c1c', 'start', 700)

def routed(svg, pts, color, width=4):
    d = 'M' + ' L'.join(f'{x},{y}' for x, y in pts)
    svg.add(f'<path d="{d}" fill="none" stroke="#00000022" stroke-width="{width + 3}" stroke-linecap="round" stroke-linejoin="round"/>')
    svg.add(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>')
    for (x, y) in (pts[0], pts[-1]):
        svg.add(f'<circle cx="{x}" cy="{y}" r="4" fill="{color}" stroke="#fff" stroke-width="1.5"/>')

def gap_note(svg, r1, r2, text):
    y1, y2 = Y(r1) - 8, Y(r2) + 8
    x = BX - 10
    svg.add(f'<path d="M{x},{y1} L{x - 8},{y1} L{x - 8},{y2} L{x},{y2}" fill="none" stroke="#a8a29e" stroke-width="2" stroke-dasharray="4 3"/>')
    svg.text(x - 14, (y1 + y2) / 2 + 4, text, 12, '#78716c', 'end')

def page(title, subtitle, svg, steps, table, file):
    head = f'''<div class="head"><h1>{html.escape(title)}</h1><p>{html.escape(subtitle)}</p></div>'''
    rows = ''.join(f'<tr><td><span class="sw" style="background:{c}"></span>{html.escape(a)}</td><td>{html.escape(b)}</td><td>{html.escape(d)}</td></tr>' for c, a, b, d in table)
    steps_html = ''.join(f'<li>{s}</li>' for s in steps)
    doc = f'''<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><style>
body{{margin:0;font-family:"Noto Sans CJK KR","Malgun Gothic",sans-serif;background:#faf8f4;color:#1f2937}}
.wrap{{width:{W}px;position:relative}}
.head{{position:absolute;left:40px;top:26px;right:40px}}
h1{{margin:0;font-size:34px;letter-spacing:-.02em}} .head p{{margin:6px 0 0;font-size:17px;color:#57534e}}
.side{{position:absolute;left:1230px;top:{BY - 10}px;width:430px}}
.card{{background:#fff;border:1px solid #e7e2d8;border-radius:16px;padding:16px 18px;margin-bottom:16px;box-shadow:0 2px 0 #eee7da}}
.card h2{{margin:0 0 10px;font-size:18px}}
table{{width:100%;border-collapse:collapse;font-size:14px}} td{{padding:6px 4px;border-top:1px solid #f0ebe1;vertical-align:top}}
td:first-child{{font-weight:700;white-space:nowrap}} td:last-child{{color:#57534e;white-space:nowrap}}
.sw{{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}}
ol{{margin:0;padding-left:20px;font-size:14.5px;line-height:1.7}} b{{color:#b91c1c}}
</style><div class="wrap">{head}
<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Noto Sans CJK KR, Malgun Gothic, sans-serif">{''.join(svg.parts)}</svg>
<div class="side"><div class="card"><h2>연결표</h2><table><tr><td>부품</td><td>Pico 핀 (물리 번호)</td><td>빵판 위치</td></tr>{rows}</table></div>
<div class="card"><h2>순서</h2><ol>{steps_html}</ol></div></div></div></html>'''
    open(file, 'w', encoding='utf-8').write(doc)


def common_led_button(s):
    # 버튼 27·29줄 (홈 걸치기, 대각선 다리: 왼쪽 위 e27 ↔ 오른쪽 아래 f29)
    button(s, 27, 29)
    wire(s, hole('b', 19), hole('b', 27), COLOR['btn'], bend=-30)
    wire(s, hole('j', 29), (RAIL['R-'], Y(29)), COLOR['gnd'])
    # LED 34~40줄: GP15 → 34줄 → 330Ω → 38줄 LED(+) → 40줄 LED(−) → − 레일
    wire(s, hole('a', 20), hole('a', 34), COLOR['led'], bend=-36)
    resistor(s, 'c', 34, 38)
    led(s, 'd', 38, 40)
    wire(s, hole('a', 40), (RAIL['L-'], Y(40)), COLOR['gnd'])
    wire(s, hole('a', 18), (RAIL['L-'], Y(18)), COLOR['gnd'])


def board_B(file):
    s = Svg()
    used = [1, 2, 3, 18, 19, 20, 21, 31, 32, 33, 34, 36, 38]
    breadboard(s, used); pico(s, 'B 보드', used)
    wire(s, hole('j', 5), (RAIL['R+'], Y(5)), COLOR['pwr'])
    wire(s, hole('j', 3), (RAIL['R-'], Y(3)), COLOR['gnd'])
    common_led_button(s)
    # 가변저항: 다리 f45 · f47 · f49
    pot(s, 'f', [45, 47, 49])
    wire(s, hole('j', 45), (RAIL['R+'], Y(45)), COLOR['pwr'])
    split_bridge(s, 'R+'); split_bridge(s, 'R-'); split_bridge(s, 'L-'); split_note(s)
    wire(s, hole('h', 47), hole('i', 10), COLOR['pot'], bend=70)
    wire(s, hole('h', 49), hole('j', 8), COLOR['gnd'], bend=96, width=4)
    # 조이스틱 HW-504: 핀 5개를 54~58줄 f열에 한 줄에 하나씩 꽂아 세운다 (선 없이)
    JR = 54
    jx0 = X('f')
    s.add(f'<rect x="{jx0 - 40}" y="{Y(JR) - 16}" width="34" height="{Y(JR + 4) - Y(JR) + 32}" rx="6" fill="#111827" stroke="#000"/>')
    s.add(f'<circle cx="{jx0 - 23}" cy="{(Y(JR) + Y(JR + 4)) / 2}" r="15" fill="#374151"/><circle cx="{jx0 - 23}" cy="{(Y(JR) + Y(JR + 4)) / 2}" r="8" fill="#0f172a"/>')
    s.text(jx0 - 52, (Y(JR) + Y(JR + 4)) / 2 - 6, '조이스틱 HW-504', 12.5, '#0891b2', 'end', 800)
    s.text(jx0 - 52, (Y(JR) + Y(JR + 4)) / 2 + 12, '핀 5개를 f열에 꽂아 세우기', 11.5, '#0891b2', 'end', 700)
    jpins = [('GND', COLOR['gnd'], (RAIL['R-'], Y(JR))), ('+5V', COLOR['pwr'], (RAIL['R+'], Y(JR + 1))),
             ('VRx', COLOR['joy'], hole('i', 9)), ('VRy', COLOR['joy'], hole('i', 7)), ('SW', COLOR['joy'], hole('i', 20))]
    for i, (name, color, dest) in enumerate(jpins):
        row = JR + i
        s.add(f'<circle cx="{jx0}" cy="{Y(row)}" r="5" fill="#fbbf24" stroke="#000"/>')
        s.text(X('g') - 2, Y(row) - 6, name, 10, '#0f172a', 'middle', 800)
        if dest[0] in (RAIL['R-'], RAIL['R+']):
            wire(s, hole('j', row), dest, color, width=4)
        else:
            wire(s, hole('j', row), dest, color, bend=120 + i * 18, width=4)
    for idx, (row, txt, color) in enumerate(((1, 'GP0 (1) → A GP1 (2)', COLOR['uart_tx']),
                                             (2, 'GP1 (2) ← A GP0 (1)', COLOR['uart_rx']),
                                             (3, 'GND (3) — A GND (3)', COLOR['gnd']))):
        out_label(s, row, idx, txt, color)
    s.text(BX - 188, BY - 40, 'A 보드로 3선', 15, '#059669', 'middle', 800)
    gap_note(s, 21, 26, '빈 줄 6')
    gap_note(s, 30, 33, '빈 줄 4')
    gap_note(s, 41, 44, '빈 줄 4')
    table = [
        (COLOR['btn'], '버튼', 'GP14 (19)', '27·29줄'),
        (COLOR['led'], 'LED + 220~330Ω', 'GP15 (20)', '34~40줄'),
        (COLOR['pot'], '가변저항 가운데', 'GP26 (31)', '47줄'),
        (COLOR['pwr'], '가변저항 한쪽 끝', '+ 레일 (3V3)', '45줄'),
        (COLOR['gnd'], '가변저항 다른 끝', 'AGND (33)', '49줄'),
        (COLOR['gnd'], '조이스틱 GND', '− 레일', '54줄'),
        (COLOR['pwr'], '조이스틱 +5V', '+ 레일 (3V3)', '55줄 · 5V 금지'),
        (COLOR['joy'], '조이스틱 VRx', 'GP27 (32)', '56줄'),
        (COLOR['joy'], '조이스틱 VRy', 'GP28 (34)', '57줄'),
        (COLOR['joy'], '조이스틱 SW', 'GP16 (21)', '58줄'),
        (COLOR['uart_tx'], 'A로 3선', 'GP0 · GP1 · GND', '1·2·3번'),
    ]
    steps = ['USB를 뽑고 Pico를 <b>빵판 맨 위 1~20줄</b>에 홈을 걸쳐 꽂기 (USB가 위)',
             '열 글자(a~j)는 빵판마다 순서가 달라요. <b>글자 말고 Pico 핀 바로 옆 구멍</b>을 기준으로',
             '3V3(36번) → <b>오른쪽 + 레일</b>, GND(38번·18번) → 양쪽 <b>− 레일</b>',
             '부품은 <b>줄을 띄워서</b>: 버튼 27줄, LED 34줄, 가변저항 45줄, 조이스틱 54줄',
             '버튼은 <b>가운데 홈 양쪽으로 두 칸씩</b> 걸쳐 27·29줄에. 선은 <b>대각선 두 다리</b> 쪽(왼쪽 위 27줄, 오른쪽 아래 29줄)에',
             '조이스틱(HW-504)은 <b>핀 5개를 54~58줄에 한 줄에 하나씩</b> 꽂아 세우기. 기판 글씨로 GND가 54줄 쪽인지 확인, <b>+5V 핀은 3V3(+ 레일)</b>로',
             '마지막에 A로 가는 3선 (<b>TX↔RX 교차</b>, GND 꼭)',
             '<b>전원 레일이 30줄에서 끊겨 있어요</b>: 그림의 짧은 선 3개로 위·아래 잇기 (왼쪽 −, 오른쪽 −, 오른쪽 +)',
             '5V(VBUS 40번)에는 아무것도 꽂지 않기']
    page('B 보드 넓은 배선도 — 재즈바 LED · 버튼 · 가변저항 · 조이스틱',
         '60줄 빵판 · 오른쪽 숫자 기준 (위 1 → 아래 60)', s, steps, table, file)


def board_C(file):
    s = Svg()
    used = [1, 2, 3, 18, 19, 20]
    breadboard(s, used + [38]); pico(s, 'C 보드', used + [38])
    common_led_button(s)
    wire(s, hole('j', 3), (RAIL['R-'], Y(3)), COLOR['gnd'])
    split_bridge(s, 'L-'); split_note(s)
    for idx, (row, txt, color) in enumerate(((1, 'GP0 (1) → A GP5 (7)', COLOR['uart_tx']),
                                             (2, 'GP1 (2) ← A GP4 (6)', COLOR['uart_rx']),
                                             (3, 'GND (3) — A GND (8)', COLOR['gnd']))):
        out_label(s, row, idx, txt, color)
    s.text(BX - 188, BY - 40, 'A 보드로 3선', 15, '#059669', 'middle', 800)
    gap_note(s, 21, 26, '빈 줄 6')
    gap_note(s, 30, 33, '빈 줄 4')
    table = [
        (COLOR['btn'], '버튼', 'GP14 (19)', '27·29줄'),
        (COLOR['led'], 'LED + 220~330Ω', 'GP15 (20)', '34~40줄'),
        (COLOR['gnd'], 'GND', 'GND (18) · GND (38)', '양쪽 − 레일'),
        (COLOR['uart_tx'], 'C GP0 (1)', '→ A GP5 (7)', 'C → A'),
        (COLOR['uart_rx'], 'C GP1 (2)', '← A GP4 (6)', 'A → C'),
        (COLOR['gnd'], 'C GND (3)', '— A GND (8)', '공통'),
    ]
    steps = ['USB를 뽑고 Pico를 <b>빵판 맨 위 1~20줄</b>에 (USB가 위)',
             '열 글자(a~j)는 빵판마다 순서가 달라요. <b>글자 말고 Pico 핀 바로 옆 구멍</b>을 기준으로',
             'GND(18번) → 왼쪽 − 레일, GND(38번) → 오른쪽 − 레일',
             '<b>왼쪽 − 레일이 30줄에서 끊겨 있으니</b> 짧은 선으로 위·아래 잇기',
             '버튼은 <b>홈 양쪽 두 칸씩</b> 걸쳐 27·29줄. LED는 34줄: GP15 → 저항 → LED',
             'A로 가는 3선: <b>C GP0 → A GP5</b>, <b>C GP1 ← A GP4</b>, GND끼리',
             'C는 가변저항·조이스틱 없음. 5V(40번) 쓰지 않기']
    page('C 보드 넓은 배선도 — 옥상 정원 LED · 버튼',
         '60줄 빵판 · B와 같은 자리 (가변저항·조이스틱 없음)', s, steps, table, file)


def board_A(file):
    s = Svg()
    used = [1, 2, 3, 6, 7, 8, 12, 13, 14, 15, 16, 17, 36]
    breadboard(s, used); pico(s, 'A 보드', used)
    # RC522: 핀 8개를 40~47줄 d열에 한 줄에 하나씩 꽂아 세운다 (선 없이)
    RR = 40
    xd = X('d')
    s.add(f'<rect x="{xd + 8}" y="{Y(RR) - 16}" width="30" height="{Y(RR + 7) - Y(RR) + 32}" rx="5" fill="#1d4ed8" stroke="#1e3a8a"/>')
    s.text(xd + 62, (Y(RR) + Y(RR + 7)) / 2 - 8, 'RC522 카드 리더', 13, '#1d4ed8', 'start', 800)
    s.text(xd + 62, (Y(RR) + Y(RR + 7)) / 2 + 12, '핀 8개를 d열에 꽂아 세우기', 11.5, '#1d4ed8', 'start', 700)
    pins = [('3.3V', 'PWR', COLOR['pwr']), ('RST', 12, COLOR['spi']), ('GND', 13, COLOR['gnd']), ('IRQ', None, None),
            ('MISO', 16, COLOR['spi']), ('MOSI', 15, COLOR['spi']), ('SCK', 14, COLOR['spi']), ('SDA', 17, COLOR['spi'])]
    for i, (name, pin, color) in enumerate(pins):
        row = RR + i
        s.add(f'<circle cx="{xd}" cy="{Y(row)}" r="5" fill="#fbbf24" stroke="#000"/>')
        s.text(X('c') - 2, Y(row) - 6, name, 9.5, '#0f172a', 'middle', 800)
        if pin == 'PWR':
            routed(s, [(X('e'), Y(row)), (X('j') + 13, Y(row)), (X('j') + 13, Y(5)), (X('j'), Y(5))], color)
            s.text(X('j') + 20, Y(22), '3.3V 선', 12, '#dc2626', 'start', 700)
        elif pin:
            wire(s, hole('a' if pin == 13 else 'b', row), hole('a' if pin == 13 else 'b', pin), color, bend=-46 - i * 9, width=4)
    for idx, (row, txt, color) in enumerate(((1, 'GP0 (1) → B GP1 (2)', COLOR['uart_tx']),
                                             (2, 'GP1 (2) ← B GP0 (1)', COLOR['uart_rx']),
                                             (3, 'GND (3) — B GND (3)', COLOR['gnd']))):
        out_label(s, row, idx, txt, color)
    for idx, (row, txt, color) in enumerate(((6, 'GP4 (6) → C GP1 (2)', COLOR['uart_tx']),
                                             (7, 'GP5 (7) ← C GP0 (1)', COLOR['uart_rx']),
                                             (8, 'GND (8) — C GND (3)', COLOR['gnd']))):
        out_label(s, row, idx + 3.4, txt, color)
    s.text(BX - 188, BY - 40, 'B 보드로 3선', 15, '#059669', 'middle', 800)
    s.text(BX - 188, BY + 107, 'C 보드로 3선', 15, '#d97706', 'middle', 800)
    table = [
        (COLOR['pwr'], 'RC522 3.3V', '3V3 (36)', '40줄'),
        (COLOR['spi'], 'RC522 RST', 'GP9 (12)', '41줄'),
        (COLOR['gnd'], 'RC522 GND', 'GND (13)', '42줄'),
        (COLOR['gnd'], 'RC522 IRQ', '연결 안 함', '43줄'),
        (COLOR['spi'], 'RC522 MISO', 'GP12 (16)', '44줄'),
        (COLOR['spi'], 'RC522 MOSI', 'GP11 (15)', '45줄'),
        (COLOR['spi'], 'RC522 SCK', 'GP10 (14)', '46줄'),
        (COLOR['spi'], 'RC522 SDA', 'GP13 (17)', '47줄'),
        (COLOR['uart_tx'], 'B로 3선', 'GP0 · GP1 · GND', '1·2·3번'),
        (COLOR['uart_rx'], 'C로 3선', 'GP4 · GP5 · GND', '6·7·8번'),
    ]
    steps = ['Pico를 빵판 맨 위 1~20줄에 (USB가 위). A는 <b>전원 레일을 쓰지 않음</b>',
             '열 글자(a~j)는 빵판마다 순서가 달라요. <b>글자 말고 Pico 핀 바로 옆 구멍</b>을 기준으로',
             'RC522는 <b>핀 8개를 40~47줄 d열에 한 줄에 하나씩</b> 꽂아 세우기. 기판 글씨 순서: 3.3V·RST·GND·IRQ·MISO·MOSI·SCK·SDA',
             '같은 줄 남는 구멍에서 선 7개 (IRQ 43줄은 비움). 3.3V(40줄)는 <b>36번 핀(5줄 오른쪽)</b>으로. 5V(40번 핀) 금지',
             'B·C로 가는 선은 1~3번, 6~8번 핀 옆 구멍에서. <b>TX↔RX 교차</b>, GND 각각',
             '키패드는 지금 꺼져 있어 <b>연결하지 않음</b>',
             'A만 노트북 USB(웹 연결), B·C는 각자 USB 전원. 전원핀끼리 잇지 않기']
    page('A 보드 넓은 배선도 — RC522 카드 리더 · B/C 통신',
         'A ↔ B: 1·2·3번 핀 · A ↔ C: 6·7·8번 핀', s, steps, table, file)


def right_top_guide(svg, used_rows):
    """오른쪽 위 핀을 USB 쪽부터 센 번호로 안내. 안 쓰는 구멍에는 X 표시."""
    for r in range(1, 6):
        if r in used_rows:
            continue
        x, y = X('j'), Y(r)
        svg.add(f'<path d="M{x - 6},{y - 6} L{x + 6},{y + 6} M{x + 6},{y - 6} L{x - 6},{y + 6}" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/>')


def board_C_final(file):
    """C 보드 최종본: LED 없이 버튼만. 왼쪽 레일은 쓰지 않는다."""
    s = Svg()
    used = [1, 2, 3, 19]
    breadboard(s, used + [38]); pico(s, 'C 보드', used + [38])
    button(s, 27, 29)
    wire(s, hole('b', 19), hole('b', 27), COLOR['btn'], bend=-30)      # GP14 → 버튼 왼쪽 위 다리 줄
    wire(s, hole('j', 3), (RAIL['R-'], Y(3)), COLOR['gnd'])             # GND 38 → 오른쪽 − 레일
    wire(s, hole('j', 29), (RAIL['R-'], Y(29)), COLOR['gnd'])           # 버튼 오른쪽 아래 다리 줄 → − 레일
    for idx, (row, txt, color) in enumerate(((1, 'GP0 (1) → A GP5 (7)', COLOR['uart_tx']),
                                             (2, 'GP1 (2) ← A GP4 (6)', COLOR['uart_rx']),
                                             (3, 'GND (3) — A GND (8)', COLOR['gnd']))):
        out_label(s, row, idx, txt, color)
    s.text(BX - 188, BY - 40, 'A 보드로 3선', 15, '#059669', 'middle', 800)
    x = RAIL['R+'] + 24
    right_top_guide(s, [3])
    s.text(x, Y(1) + 15, '← 1·2번째 핀: 비움 (5V)', 13, '#dc2626', 'start', 800)
    s.text(x, Y(3) + 5, '← ① 3번째 핀 (GND 38) → 파란 − 줄', 13.5, '#1f2937', 'start', 800)
    s.text(x, Y(4) + 12, '   4·5번째 핀: 비움', 13, '#dc2626', 'start', 700)
    s.text(x, Y(12), '파란 선 바로 옆 안쪽 줄 = −', 13.5, '#2563eb', 'start', 800)
    s.text(x, Y(12) + 20, '바깥 빨간 줄(+)은 안 씀', 13, '#dc2626', 'start', 700)
    s.text(x, Y(29) + 5, '← ③ 버튼 → 파란 − 줄', 13.5, '#1f2937', 'start', 800)
    s.text(BX - 14, Y(19) + 5, '② GP14 →', 13.5, '#16a34a', 'end', 800)
    s.text(BX - 14, Y(27) + 5, '버튼 왼쪽 위 다리 줄', 13, '#16a34a', 'end', 700)
    s.text(BX - 14, Y(36), '왼쪽 레일: 아무것도 안 꽂음', 13.5, '#78716c', 'end', 800)
    table = [
        (COLOR['btn'], '② 버튼 신호', 'GP14 (19, 왼쪽 아래 두 번째)', '19줄 → 27줄'),
        (COLOR['gnd'], '① GND', 'GND 38 (오른쪽 위 세 번째)', '3줄 → − 레일'),
        (COLOR['gnd'], '③ 버튼 GND', '버튼 오른쪽 아래 다리', '29줄 → − 레일'),
        (COLOR['uart_tx'], 'C GP0 (1)', '→ A GP5 (7)', 'C → A'),
        (COLOR['uart_rx'], 'C GP1 (2)', '← A GP4 (6)', 'A → C'),
        (COLOR['gnd'], 'C GND (3)', '— A GND (8)', '공통'),
    ]
    steps = ['선은 <b>A로 가는 3개 + 버튼용 3개</b>, 이게 전부예요',
             '① Pico <b>오른쪽 위에서 세 번째 핀(GND 38)</b> 옆 → 오른쪽 <b>파란 선 바로 옆 줄(−)</b>',
             '② Pico <b>왼쪽 아래에서 두 번째 핀(GP14)</b> 옆 → 버튼 <b>왼쪽 위 다리</b> 줄',
             '③ 버튼 <b>오른쪽 아래 다리</b> 줄 → ①과 <b>같은 파란 − 줄</b> (30줄보다 위)',
             '버튼은 가운데 홈을 걸쳐서. ②와 ③은 <b>대각선</b> 다리',
             'LED · 저항 · 왼쪽 레일 선은 <b>모두 빼기</b>. 5V(오른쪽 맨 위 핀)에는 아무것도 안 꽂기']
    page('C 보드 최종 배선 — 버튼만 (LED 없음)',
         '60줄 빵판 · 오른쪽 숫자 기준 (위 1 → 아래 60)', s, steps, table, file)


def pot_upright(svg, col, rows):
    """패널용 16mm 가변저항을 세워서 꽂은 모습 (위에서 본 그림). 다리 3개는 같은 세로줄, 손잡이는 왼쪽."""
    x = X(col)
    ys = [Y(r) for r in rows]
    cy = (ys[0] + ys[-1]) / 2
    svg.add(f'<rect x="{x - 210}" y="{cy - 16}" width="140" height="32" rx="6" fill="#9ca3af" stroke="#4b5563"/>')
    for i in range(6):
        svg.add(f'<line x1="{x - 200 + i * 10}" y1="{cy - 16}" x2="{x - 200 + i * 10}" y2="{cy + 16}" stroke="#6b7280" stroke-width="2"/>')
    svg.add(f'<rect x="{x - 72}" y="{cy - 62}" width="58" height="124" rx="10" fill="#c7a26b" stroke="#7c5a2a" stroke-width="2"/>')
    svg.text(x - 43, cy + 5, 'B10K', 11, '#4a3410', 'middle', 800)
    for y in ys:
        svg.add(f'<line x1="{x - 14}" y1="{y}" x2="{x}" y2="{y}" stroke="#9ca3af" stroke-width="3"/>')
        svg.add(f'<circle cx="{x}" cy="{y}" r="5" fill="#fbbf24" stroke="#000"/>')
    svg.text(x - 140, cy - 26, '손잡이는 옆(왼쪽)으로', 11.5, '#6b7280', 'middle', 700)
    svg.text(x - 43, ys[-1] + 40, '가변저항 · 세워서 다리 3개', 12, '#c026d3', 'middle', 800)


def joy_upright(svg, col, first_row):
    """HW-504 기판을 세워서 꺾인 핀 5개를 아래로 꽂은 모습 (위에서 본 그림). 스틱은 왼쪽."""
    x = X(col)
    y1, y2 = Y(first_row), Y(first_row + 4)
    cy = (y1 + y2) / 2
    svg.add(f'<rect x="{x - 168}" y="{cy - 46}" width="150" height="92" rx="12" fill="#1f2937" stroke="#000"/>')
    svg.add(f'<circle cx="{x - 118}" cy="{cy}" r="38" fill="#111827" stroke="#374151" stroke-width="3"/>')
    svg.add(f'<rect x="{x - 18}" y="{cy - 100}" width="10" height="200" rx="3" fill="#0f172a"/>')
    svg.text(x - 93, cy - 58, '조이스틱 HW-504', 12.5, '#0891b2', 'middle', 800)
    svg.text(x - 93, cy + 66, '기판을 세워서 핀 5개를 아래로', 11.5, '#0891b2', 'middle', 700)


def board_B_final(file):
    """B 보드 최종본: LED 없이 버튼 · 가변저항 · 조이스틱. 왼쪽 레일은 쓰지 않는다."""
    s = Svg()
    C_VRX, C_VRY, C_SW = '#0891b2', '#ea580c', '#2563eb'   # 조이스틱 신호선 3개는 색을 다르게
    used = [1, 2, 3, 19, 21, 31, 32, 33, 34, 36, 38]
    breadboard(s, used); pico(s, 'B 보드', used)
    wire(s, hole('j', 5), (RAIL['R+'], Y(5)), COLOR['pwr'])            # ① 3V3 36 → + 레일
    wire(s, hole('j', 3), (RAIL['R-'], Y(3)), COLOR['gnd'])            # ② GND 38 → − 레일
    button(s, 27, 29)
    wire(s, hole('b', 19), hole('b', 27), COLOR['btn'], bend=-30)
    wire(s, hole('j', 29), (RAIL['R-'], Y(29)), COLOR['gnd'])
    pot_upright(s, 'f', [36, 38, 40])
    wire(s, hole('j', 36), (RAIL['R+'], Y(36)), COLOR['pwr'])
    # 30줄 끊김 잇기: 구멍이 겹치지 않게 − 는 25↔34, + 는 27↔33
    split_bridge(s, 'R-', 25, 34, out=48)
    split_bridge(s, 'R+', 27, 33, out=24)
    split_note(s, 76, '← 30줄에서 레일 끊김')
    s.text(RAIL['R+'] + 100, Y(30) + 40, '검은 선: − 줄 25 ↔ 34', 13, COLOR['gnd'], 'start', 800)
    s.text(RAIL['R+'] + 100, Y(30) + 60, '빨간 선: + 줄 27 ↔ 33', 13, COLOR['pwr'], 'start', 800)
    s.text(RAIL['R+'] + 100, Y(30) + 80, '구멍 하나에 선 하나', 13, '#57534e', 'start', 700)
    wire(s, hole('h', 38), hole('i', 10), COLOR['pot'], bend=70)
    wire(s, hole('h', 40), hole('j', 8), COLOR['gnd'], bend=96, width=4)
    JR = 47
    jx0 = X('f')
    joy_upright(s, 'f', JR)
    jpins = [('GND', COLOR['gnd'], (RAIL['R-'], Y(JR))), ('+5V', COLOR['pwr'], (RAIL['R+'], Y(JR + 1))),
             ('VRx', C_VRX, hole('i', 9)), ('VRy', C_VRY, hole('i', 7)), ('SW', C_SW, hole('i', 20))]
    for i, (name, color, dest) in enumerate(jpins):
        row = JR + i
        s.add(f'<circle cx="{jx0}" cy="{Y(row)}" r="5" fill="#fbbf24" stroke="#000"/>')
        s.text(X('g') - 2, Y(row) - 6, name, 10, '#0f172a', 'middle', 800)
        if dest[0] in (RAIL['R-'], RAIL['R+']):
            wire(s, hole('j', row), dest, color, width=4)
        else:
            wire(s, hole('j', row), dest, color, bend=120 + i * 18, width=4)
    gap_note(s, 30, 35, '빈 줄 6'); gap_note(s, 41, 46, '빈 줄 6')
    for idx, (row, txt, color) in enumerate(((1, 'GP0 (1) → A GP1 (2)', COLOR['uart_tx']),
                                             (2, 'GP1 (2) ← A GP0 (1)', COLOR['uart_rx']),
                                             (3, 'GND (3) — A GND (3)', COLOR['gnd']))):
        out_label(s, row, idx, txt, color)
    s.text(BX - 188, BY - 40, 'A 보드로 3선', 15, '#059669', 'middle', 800)
    x = RAIL['R+'] + 24
    right_top_guide(s, [3, 5])
    s.text(x, Y(1) + 15, '← 1·2번째 핀: 비움 (5V)', 13, '#dc2626', 'start', 800)
    s.text(x, Y(3) + 5, '← 3번째 핀 (GND 38) → 파란 − 줄', 13, '#1f2937', 'start', 800)
    s.text(x, Y(4) + 5, '← 4번째 핀: 비움', 13, '#dc2626', 'start', 800)
    s.text(x, Y(5) + 5, '← 5번째 핀 (3V3 36) → 빨간 + 줄', 13, '#dc2626', 'start', 800)
    s.text(x, Y(1) - 14, 'USB 쪽부터 센 오른쪽 핀 번호', 12, '#57534e', 'start', 800)
    for row, txt, color in ((7, '← 7번째 GP28 ← 조이스틱 VRy (주황)', C_VRY),
                            (8, '← 8번째 AGND ← 가변저항 끝', COLOR['gnd']),
                            (9, '← 9번째 GP27 ← 조이스틱 VRx (청록)', C_VRX),
                            (10, '← 10번째 GP26 ← 가변저항 가운데', COLOR['pot']),
                            (20, '← 20번째 GP16 ← SW (파랑)', C_SW)):
        lx = x + 76
        s.add(f'<line x1="{X("j") + 8}" y1="{Y(row)}" x2="{lx - 6}" y2="{Y(row)}" stroke="#a8a29e" stroke-width="1.5" stroke-dasharray="3 3"/>')
        s.text(lx, Y(row) + 5, txt, 12.5, color, 'start', 800)
    s.text(x + 76, Y(15), '안쪽(파란 선 옆) = −', 13, '#2563eb', 'start', 800)
    s.text(x + 76, Y(15) + 20, '바깥(빨간 선 옆) = +', 13, '#dc2626', 'start', 800)
    s.text(BX - 14, Y(56), '왼쪽 레일: 아무것도 안 꽂음', 13.5, '#78716c', 'end', 800)
    table = [
        (COLOR['pwr'], '3V3 → + 레일', '3V3 (36, 오른쪽 위 다섯 번째)', '5줄'),
        (COLOR['gnd'], 'GND → − 레일', 'GND (38, 오른쪽 위 세 번째)', '3줄'),
        (COLOR['btn'], '버튼', 'GP14 (19)', '27·29줄'),
        (COLOR['pot'], '가변저항 가운데', 'GP26 (31)', '38줄'),
        (COLOR['pwr'], '가변저항 한쪽 끝', '+ 레일', '36줄'),
        (COLOR['gnd'], '가변저항 다른 끝', 'AGND (33)', '40줄'),
        (COLOR['gnd'], '조이스틱 GND', '− 레일', '47줄'),
        (COLOR['pwr'], '조이스틱 +5V', '+ 레일 (3V3)', '48줄'),
        (C_VRX, '조이스틱 VRx', 'GP27 (32) · 9번째', '49줄'),
        (C_VRY, '조이스틱 VRy', 'GP28 (34) · 7번째', '50줄'),
        (C_SW, '조이스틱 SW', 'GP16 (21) · 20번째', '51줄'),
        (COLOR['uart_tx'], 'A로 3선', 'GP0 · GP1 · GND', '1·2·3번'),
    ]
    steps = ['C와 같아요: Pico 1~20줄, A로 3선, 버튼(19줄 → 27줄, 29줄 → − 레일)',
             '<b>오른쪽 위 세 번째 핀(GND 38)</b> → 파란 − 줄, <b>다섯 번째 핀(3V3 36)</b> → 빨간 + 줄. 맨 위 두 핀(5V)은 비우기',
             '<b>30줄에서 레일이 끊겨요</b>: 선 2개로 − 줄 위·아래(25↔34줄), + 줄 위·아래(27↔33줄) 잇기. <b>구멍 하나에 선 하나</b>',
             '가변저항은 <b>세워서</b> 다리 3개를 f열 36·38·40줄에 (손잡이는 옆으로). 36 → + 레일, 38(가운데) → GP26, 40 → AGND',
             '조이스틱은 <b>기판을 세워서</b> 꺾인 핀 5개를 f열 47~51줄에. 기판 글씨 <b>GND가 47줄</b>, SW가 51줄. +5V 핀도 <b>3V3(+ 레일)</b>로',
             'LED · 저항 · 왼쪽 레일 선은 <b>없음</b>. 안 되는 선이 있으면 <b>점퍼선부터 바꿔 보기</b>']
    page('B 보드 최종 배선 — 버튼 · 가변저항 · 조이스틱 (LED 없음)',
         '60줄 빵판 · 오른쪽 숫자 기준 (위 1 → 아래 60)', s, steps, table, file)


def board_A_final(file):
    """A 보드 최종본: RC522를 세워서 꽂고, 선마다 색을 다르게, 핀은 USB 쪽부터 센 번호로."""
    s = Svg()
    used = [1, 2, 3, 6, 7, 8, 12, 13, 14, 15, 16, 17, 36]
    breadboard(s, used); pico(s, 'A 보드', used)
    RR = 40
    xd = X('d')
    s.add(f'<rect x="{xd + 8}" y="{Y(RR) - 16}" width="30" height="{Y(RR + 7) - Y(RR) + 32}" rx="5" fill="#1d4ed8" stroke="#1e3a8a"/>')
    s.text(xd + 62, (Y(RR) + Y(RR + 7)) / 2 - 8, 'RC522 카드 리더', 13, '#1d4ed8', 'start', 800)
    s.text(xd + 62, (Y(RR) + Y(RR + 7)) / 2 + 12, '세워서 핀 8개를 d열에', 11.5, '#1d4ed8', 'start', 700)
    C = {'3.3V': '#dc2626', 'RST': '#7c3aed', 'GND': '#1f2937', 'MISO': '#ea580c', 'MOSI': '#0891b2', 'SCK': '#2563eb', 'SDA': '#db2777'}
    pins = [('3.3V', 'PWR'), ('RST', 12), ('GND', 13), ('IRQ', None), ('MISO', 16), ('MOSI', 15), ('SCK', 14), ('SDA', 17)]
    for i, (name, pin) in enumerate(pins):
        row = RR + i
        s.add(f'<circle cx="{xd}" cy="{Y(row)}" r="5" fill="#fbbf24" stroke="#000"/>')
        s.text(X('c') - 2, Y(row) - 6, name, 9.5, '#0f172a', 'middle', 800)
        if pin == 'PWR':
            routed(s, [(X('e'), Y(row)), (X('j') + 13, Y(row)), (X('j') + 13, Y(5)), (X('j'), Y(5))], C[name], width=5)
        elif pin:
            wire(s, hole('a' if pin == 13 else 'b', row), hole('a' if pin == 13 else 'b', pin), C[name], bend=-46 - i * 9, width=5)
        else:
            s.text(xd + 62, Y(RR + 6) + 4, 'IRQ(43줄): 비움', 11.5, '#78716c', 'start', 700)
    for idx, (row, txt, color) in enumerate(((1, 'GP0 (1) → B GP1 (2)', COLOR['uart_tx']),
                                             (2, 'GP1 (2) ← B GP0 (1)', COLOR['uart_rx']),
                                             (3, 'GND (3) — B GND (3)', COLOR['gnd']))):
        out_label(s, row, idx, txt, color)
    for idx, (row, txt, color) in enumerate(((6, 'GP4 (6) → C GP1 (2)', COLOR['uart_tx']),
                                             (7, 'GP5 (7) ← C GP0 (1)', COLOR['uart_rx']),
                                             (8, 'GND (8) — C GND (3)', COLOR['gnd']))):
        out_label(s, row, idx + 3, txt, color)
    s.text(240, BY - 6 + 40 + 5, 'B 보드로 →', 15, '#059669', 'end', 800)
    s.text(240, BY - 6 + 160 + 5, 'C 보드로 →', 15, '#d97706', 'end', 800)
    # 왼쪽 핀 번호 (USB 쪽부터)
    for row, txt, color in ((12, '왼쪽 12번째 핀 GP9 ← RST', C['RST']), (13, '왼쪽 13번째 핀 GND ← GND', C['GND']),
                            (14, '왼쪽 14번째 핀 GP10 ← SCK', C['SCK']), (15, '왼쪽 15번째 핀 GP11 ← MOSI', C['MOSI']),
                            (16, '왼쪽 16번째 핀 GP12 ← MISO', C['MISO']), (17, '왼쪽 17번째 핀 GP13 ← SDA', C['SDA'])):
        s.text(BX - 14, Y(row) + 5, txt, 13, color, 'end', 800)
    x = RAIL['R+'] + 24
    right_top_guide(s, [5])
    s.text(x, Y(1) + 15, '← 1~4번째 핀: 비움 (5V 등)', 13, '#dc2626', 'start', 800)
    s.text(x, Y(5) + 5, '← 5번째 핀 (3V3) ← RC522 3.3V (빨간 선)', 13, C['3.3V'], 'start', 800)
    s.text(x, Y(8), 'A는 전원 레일을 안 써요', 13, '#57534e', 'start', 800)
    table = [
        (C['3.3V'], 'RC522 3.3V', '오른쪽 5번째 (3V3 36)', '40줄'),
        (C['RST'], 'RC522 RST', '왼쪽 12번째 (GP9)', '41줄'),
        (C['GND'], 'RC522 GND', '왼쪽 13번째 (GND)', '42줄'),
        ('#a8a29e', 'RC522 IRQ', '연결 안 함', '43줄'),
        (C['MISO'], 'RC522 MISO', '왼쪽 16번째 (GP12)', '44줄'),
        (C['MOSI'], 'RC522 MOSI', '왼쪽 15번째 (GP11)', '45줄'),
        (C['SCK'], 'RC522 SCK', '왼쪽 14번째 (GP10)', '46줄'),
        (C['SDA'], 'RC522 SDA', '왼쪽 17번째 (GP13)', '47줄'),
        (COLOR['uart_tx'], 'B로 3선', '왼쪽 1·2·3번째', 'GP0 · GP1 · GND'),
        (COLOR['uart_rx'], 'C로 3선', '왼쪽 6·7·8번째', 'GP4 · GP5 · GND'),
    ]
    steps = ['Pico를 1~20줄에 (USB가 위). A는 <b>전원 레일을 쓰지 않아요</b>',
             'RC522를 <b>세워서</b> 핀 8개를 d열 40~47줄에. 기판 글씨 순서: <b>3.3V가 40줄(위)</b> → RST · GND · IRQ · MISO · MOSI · SCK · SDA',
             '같은 줄 a·b 구멍에서 Pico <b>왼쪽 12~17번째 핀</b>으로 선 6개 (IRQ는 비움)',
             'RC522 3.3V(40줄)는 홈을 건너 <b>오른쪽 5번째 핀(3V3)</b>으로. 1~4번째(5V 등)는 비우기',
             'B로: 왼쪽 <b>1·2·3번째</b> → B의 <b>2·1·3번째</b> (1↔2 엇갈려서, GND끼리)',
             'C로: 왼쪽 <b>6·7·8번째</b> → C의 <b>2·1·3번째</b> (엇갈려서, GND끼리)',
             '안 되는 선이 있으면 <b>점퍼선부터 바꿔 보기</b>']
    page('A 보드 최종 배선 — RC522 카드 리더 · B/C 통신',
         '60줄 빵판 · 오른쪽 숫자 기준 (위 1 → 아래 60)', s, steps, table, file)


if __name__ == '__main__':
    out = sys.argv[1]
    board_A(out + '/A.html'); board_B(out + '/B.html'); board_C(out + '/C.html'); board_C_final(out + '/C-final.html'); board_B_final(out + '/B-final.html'); board_A_final(out + '/A-final.html')
    print('ok')
