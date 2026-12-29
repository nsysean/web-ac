import pathlib, sys
p = pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else pathlib.Path.home()/'workspace/web-ac/src/ui/select.js'
s = p.read_text()
def rep(old, new, n=1):
    global s
    c = s.count(old); assert c == n, f'anchor {c}!={n}: {old[:90]!r}'
    s = s.replace(old, new)
# layout: cars wider so the list exists at 720p (iter1: carList h=0)
rep("""  grid-template-columns:minmax(0,1.4fr) minmax(0,1.05fr) 324px}""",
"""  grid-template-columns:minmax(0,1.65fr) minmax(0,0.9fr) 300px}""")
rep(""".sel-hero{flex:none}""",
""".sel-hero{flex:none;display:grid;column-gap:16px;
  grid-template-columns:minmax(0,1.45fr) minmax(0,1fr)}
.sel-hero-head,.sel-livery-strip{grid-column:1/-1}
.sel-hero-void{grid-column:1}
.sel-tags{grid-column:1}
.sel-spec-band{grid-column:2;grid-row:3/5}""")
rep(""".sel-brand-badge{flex:none;width:26px;height:26px;display:grid;place-items:center;
  background:#333331;color:#fff;font-weight:800;font-size:14px}
.sel-hero-name{margin:0;font-size:clamp(22px,2.6vw,30px);font-weight:300;""",
""".sel-brand-badge{flex:none;width:34px;height:34px;display:grid;place-items:center;
  background:#333331;color:#fff;font-weight:800;font-size:17px}
.sel-hero-name{margin:0;font-size:clamp(24px,2.4vw,40px);font-weight:300;""")
rep(""".sel-bookmark{margin-left:auto;flex:none;width:12px;height:18px;background:#dd5911;
  clip-path:polygon(0 0,100% 0,100% 100%,50% 72%,0 100%)}""",
""".sel-bookmark{margin-left:auto;flex:none;width:16px;height:24px;padding:0;border:0;
  background:#55554f;cursor:pointer;
  clip-path:polygon(0 0,100% 0,100% 100%,50% 72%,0 100%)}
.sel-bookmark.is-fav{background:#dd5911}
.sel-bookmark:hover{background:#dd5911}""")
rep(""".sel-swatch{width:42px;height:32px;padding:0;cursor:pointer;position:relative;
  border:1px solid rgba(255,255,255,.22);overflow:hidden}
.sel-swatch::before{content:"";position:absolute;inset:0;
  background:linear-gradient(115deg,transparent 55%,rgba(255,255,255,.55) 56%,rgba(255,255,255,.55) 68%,transparent 69%)}
.sel-swatch-plate{position:absolute;left:3px;top:3px;min-width:16px;height:16px;
  display:grid;place-items:center;background:#fff;color:#111;border-radius:50%;
  font-size:10px;font-weight:800;padding:0 3px}""",
""".sel-swatch{width:34px;height:34px;padding:0;cursor:pointer;position:relative;
  border:1px solid rgba(255,255,255,.22)}""")
rep(""".sel-hero-void{position:relative;background:#000;
  background-image:radial-gradient(ellipse 74% 48% at 50% 84%,#1a1e24 0%,#0d1114 55%,#000 80%);
  padding:14px 52px 0}
.sel-hero-svg{width:100%;max-height:205px;height:auto;display:block;margin:0 auto}
.sel-hero-nav{position:absolute;bottom:12px;width:42px;height:42px;border-radius:50%;
  background:transparent;border:2px solid rgba(255,255,255,.55);color:#fff;
  font-size:24px;line-height:1;cursor:pointer}""",
""".sel-hero-void{position:relative;background:#000;overflow:hidden;
  background-image:radial-gradient(ellipse 74% 48% at 50% 84%,#1a1e24 0%,#0d1114 55%,#000 80%);
  height:clamp(200px,30vh,290px)}
.sel-hero-svg{position:absolute;left:9%;right:9%;bottom:9%;width:82%;height:auto;display:block}
.sel-hero-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;
  cursor:grab;touch-action:none}
.sel-hero-canvas:active{cursor:grabbing}
.sel-hero-nav{position:absolute;bottom:12px;width:44px;height:44px;border-radius:50%;
  background:rgba(0,0,0,.25);border:1.5px solid rgba(255,255,255,.6);color:#fff;
  display:grid;place-items:center;cursor:pointer;z-index:2}
.sel-hero-nav svg{width:23px;height:23px;fill:none;stroke:#fff;stroke-width:1.7;
  stroke-linejoin:round;stroke-linecap:round}""")
rep(""".sel-tags{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}""",
""".sel-tags{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin:8px 0}""")
rep(""".sel-spec-band{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);
  gap:16px;border-top:1px solid #333331;padding-top:9px}""",
""".sel-spec-band{display:flex;flex-direction:column;gap:5px;min-width:0}
.sel-kv-grid{display:grid;grid-template-columns:1fr 1fr;column-gap:12px}
.sel-kv-grid .sel-kv{grid-template-columns:50px 1fr}
.sel-rating{display:inline-flex;align-items:center;gap:7px;font-size:12px;margin-left:auto}
.sel-rating>span:first-child{color:#9a9a96;font-weight:600}
.sel-stars{display:inline-flex;gap:1px}
.sel-star{background:none;border:0;padding:0 1px;cursor:pointer;font-size:17px;
  line-height:1;color:#55554f}
.sel-star.is-on{color:#f5e216}
.sel-star:hover{color:#f5e216}""")
rep("""  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.sel-graph-label""",
"""  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sel-graph-label""")
rep(""".sel-filter-row{display:flex;align-items:center;justify-content:space-between;
  gap:12px;flex-wrap:wrap;margin:12px 0 6px;flex:none}
.sel-filter-cats{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#6e6e6a}
.sel-filter-cats strong{color:#e8e8e6}
.sel-filters{display:flex;flex-wrap:wrap;gap:4px}
.sel-chip{background:#1b1b1b;border:1px solid #3a3a3a;padding:4px 11px;cursor:pointer;
  font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:#9a9a96}
.sel-chip:hover{color:#fff}
.sel-chip[aria-pressed="true"]{background:#3a8cbc;border-color:#3a8cbc;color:#fff}""",
""".sel-filter-row{display:flex;align-items:center;justify-content:space-between;
  gap:8px 14px;flex-wrap:wrap;margin:10px 0 6px;flex:none}
.sel-filter-cats{display:flex;flex-wrap:wrap;gap:2px 10px}
.sel-group-tab{background:none;border:0;padding:2px 0;cursor:pointer;
  font-size:10.5px;letter-spacing:.05em;text-transform:uppercase;color:#6e6e6a}
.sel-group-tab:hover{color:#d8d8d4}
.sel-group-tab[aria-pressed="true"]{color:#fff;font-weight:700}
.sel-car-filter{display:flex;align-items:center;gap:7px;font-size:12px;color:#9a9a96}
.sel-car-filter input{width:128px;background:#1b1b1b;border:1px solid #3a3a3a;
  color:#e8e8e6;padding:4px 8px;font:inherit;font-size:12.5px}""")
rep(""".sel-car-row{display:flex;align-items:center;gap:10px;min-height:29px;""",
""".sel-car-row{display:flex;align-items:center;gap:10px;min-height:31px;""")
rep(""".sel-car-row-meta{margin-left:auto;color:#9a9a96;font-size:11.5px;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.sel-car-row.is-selected .sel-car-row-meta{color:#eaf4fb}
.sel-owned{flex:none;width:6px;height:6px;border-radius:50%;background:#8bc34a}""",
""".sel-car-row-dots{margin-left:auto;color:#fff;font-size:10px;letter-spacing:2.5px}
.sel-row-bookmark{flex:none;width:9px;height:13px;background:#dd5911;
  clip-path:polygon(0 0,100% 0,100% 100%,50% 72%,0 100%)}
.sel-owned{flex:none;width:6px;height:6px;border-radius:50%;background:#8bc34a;margin-left:auto}
.sel-car-row-dots~.sel-owned,.sel-row-bookmark~.sel-owned{margin-left:0}
.sel-car-row.is-selected .sel-owned{visibility:hidden}""")
SHOWROOM_CSS = r'''
/* showroom overlay: vanilla envs + ACC studio bar (deep §5/§9) */
.sel-showroom{position:fixed;inset:0;z-index:40;background:#000;color:#fff}
.sel-showroom[data-env="standard"]{background:radial-gradient(ellipse 90% 62% at 50% 82%,#232830 0%,#0d1114 46%,#000 78%)}
.sel-showroom[data-env="beach"]{background:linear-gradient(#8fc3e8 0%,#cfe6f4 44%,#e9e2cc 62%,#d9c49c 63%,#c9ae7e 100%)}
.sel-showroom[data-env="hangar"]{background:linear-gradient(#3c4149 0%,#26292f 58%,#17181c 59%,#101114 100%)}
.sel-showroom[data-env="industrial"]{background:linear-gradient(#33291f 0%,#211a13 56%,#14100c 57%,#0d0a08 100%)}
.sel-showroom[data-env="sunset"]{background:linear-gradient(#3a2c52 0%,#8a4460 38%,#e07a4e 56%,#5c3630 63%,#241a1c 100%)}
.sel-showroom-stage{position:absolute;inset:0}
.sel-showroom-stage::before{content:"";position:absolute;left:20%;right:20%;top:66%;
  height:14%;border-radius:50%;
  background:radial-gradient(ellipse,rgba(255,255,255,.14),rgba(255,255,255,0) 70%)}
.sel-showroom-crumb{position:absolute;left:3%;top:4%;font-size:15px;font-weight:600;
  letter-spacing:.14em;text-transform:uppercase;text-shadow:0 1px 8px rgba(0,0,0,.55)}
.sel-showroom-crumb span{color:rgba(255,255,255,.72);font-weight:400}
.sel-showroom-info{position:absolute;left:3%;bottom:13%;display:flex;
  flex-direction:column;gap:2px;text-shadow:0 1px 8px rgba(0,0,0,.6)}
.sel-showroom-info strong{font-size:clamp(24px,3vw,40px);font-weight:300;line-height:1.1}
.sel-showroom-info span{font-size:13.5px;color:rgba(255,255,255,.85);
  font-variant-numeric:tabular-nums}
.sel-showroom-hint{position:absolute;right:3%;bottom:13%;font-size:12px;
  color:rgba(255,255,255,.66);text-shadow:0 1px 6px rgba(0,0,0,.6)}
.sel-showroom-bar{position:absolute;left:3%;right:3%;bottom:3.5%;height:6.5%;
  min-height:44px;display:flex;gap:10px}
.sel-showroom-bar button{flex:1;background:rgba(0,0,0,.55);color:#fff;
  border:1px solid rgba(255,255,255,.28);font-size:14px;font-weight:700;
  letter-spacing:.07em;text-transform:uppercase;cursor:pointer}
.sel-showroom-bar button:hover{background:rgba(0,0,0,.78);border-color:#fff}
.sel-showroom-bar button[aria-pressed="true"]{border-color:#f5e216;color:#f5e216}
.sel-showroom-bar button.is-confirm{color:#8bc34a}
.sel-showroom-bar button.is-confirm:hover{color:#a4c639}

'''
rep("/* track grid (CM-Linux) */", SHOWROOM_CSS + "/* track grid (CM-Linux) */")
rep("  .sel-hero-svg{max-height:160px}\n", "  .sel-hero-void{height:200px}\n")
# stacked layout: hero back to one column
rep("""@media (max-width:1020px){
  .sel-root{overflow-y:auto}""",
"""@media (max-width:1020px){
  .sel-hero{grid-template-columns:1fr}
  .sel-spec-band{grid-column:1;grid-row:auto}
  .sel-root{overflow-y:auto}""")
p.write_text(s); print('part4 ok')
