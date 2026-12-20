// Styles of the store detail page. Kept as text: the same rules draw the preview
// and the exported images.
export const sheetCss = `
*{box-sizing:border-box;margin:0;padding:0}
body{background:#f6f4ee}
.sheet{--paper:#f6f4ee;--paper2:#eeeae0;--dark:#1d1c1a;--blue:#004aad;--ink:#19211e;--muted:#6a6e68;--line:#d9d4c6;width:860px;overflow:hidden;background:var(--paper);color:var(--ink);font-family:'Pretendard Variable',sans-serif;font-size:16px;line-height:normal;word-break:keep-all;overflow-wrap:anywhere;-webkit-font-smoothing:antialiased}
h1,h2,h3{font-family:'Noto Serif KR',serif;font-weight:600;letter-spacing:-.025em;line-height:1.38;color:var(--ink)}
h1{font-size:46px}h2{font-size:34px}h1 em,h2 em{font-style:normal;color:var(--accent)}
p{font-size:17px;line-height:1.95;color:#2c322f}img{display:block}
section{position:relative}.pad{padding:110px 72px}.center{text-align:center}.tint{background:var(--paper2)}
.kicker{display:flex;align-items:center;gap:14px;font-family:'EB Garamond',serif;font-size:13px;letter-spacing:.3em;color:var(--accent);margin-bottom:26px}
.kicker:after,.center .kicker:before{content:'';width:46px;height:1px;background:currentColor;opacity:.5}.center .kicker{justify-content:center}
.dark{background:var(--dark);color:#ece8df}.dark h1,.dark h2,.dark h3{color:#f3efe6}.dark h2 em,.dark .kicker,.dark .num{color:var(--accent-light)}.dark p{color:#cfcac0}
.topbar{background:#151514;color:#e2ded5;height:34px;display:flex;justify-content:space-between;align-items:center;padding:0 22px;font-size:11px}
.topbar .en{font-family:'EB Garamond',serif;letter-spacing:.26em}
.brand{text-align:center;padding:40px 0 0;color:var(--blue);font-family:'EB Garamond',serif}.brand b{display:block;font-weight:500;font-size:40px;letter-spacing:.06em;line-height:1}.brand span{display:block;font-size:12px;letter-spacing:.46em;margin-top:7px}
.sheetfoot{display:flex;align-items:center;gap:18px;padding:30px 72px 34px;font-size:12px;color:var(--muted)}.sheetfoot i{flex:1;height:1px;background:var(--line)}.sheetfoot .en{font-family:'EB Garamond',serif;font-size:11px;letter-spacing:.24em}
.sheetfoot.dk{background:var(--dark);color:#8f8b83}.sheetfoot.dk i{background:#3a3833}
.hero-copy{padding:76px 72px 0}.work-title{font-family:'Noto Serif KR',serif;font-size:21px;color:var(--muted);margin-top:14px;line-height:1.6}
.meta{display:flex;gap:28px;margin-top:30px;padding-top:22px;border-top:1px solid var(--line);font-size:14px;color:var(--muted)}.meta div{flex:0 1 auto;min-width:44px}.meta b{display:block;font-size:15px;color:var(--ink);font-weight:600;margin-top:4px;line-height:1.5}
.hero-image{margin-top:64px}.plain{padding:60px 72px;background:var(--paper2)}.plain img{max-width:100%;max-height:900px;margin:0 auto}
.statement{padding:120px 90px}.quote{font-family:'Noto Serif KR',serif;font-size:27px;font-weight:400;line-height:1.75}.sig{margin-top:34px;font-size:14px;color:var(--muted)}
.artist .cols{display:flex;gap:46px;margin-top:40px}.artist .cols>div:last-child{flex:1}.artist .name{width:220px;flex:none;border-top:1.5px solid var(--ink);padding-top:16px}.artist .name b{display:block;font-family:'Noto Serif KR',serif;font-size:26px;font-weight:600;line-height:1.4}
p+p{margin-top:22px}.work-body{margin-top:40px;max-width:640px}
.palette{display:flex;margin-top:44px}.palette div{flex:1;height:120px;display:flex;align-items:flex-end;padding:14px;font-size:13px}
.disc{font-size:10.5px;color:var(--muted);line-height:1.6;opacity:.85;margin-top:30px}.palette+.disc{margin-top:8px}.dark .disc{color:#8f8b83}
.point{display:flex;gap:40px;align-items:center;margin-top:64px}.point.rev{flex-direction:row-reverse}.point .crop{width:400px;height:400px;flex:none;object-fit:cover}.point>div{flex:1}.point .num{font-family:'EB Garamond',serif;font-size:15px;letter-spacing:.2em;margin-bottom:12px}.point h3{font-size:25px;margin-bottom:14px}.point p{font-size:16px}
.room{position:relative;width:100%;aspect-ratio:4/5;overflow:hidden}.room img{width:100%;height:100%;object-fit:cover}.stagetag{position:absolute;right:18px;bottom:14px;font-size:9.5px;letter-spacing:.02em;opacity:.85;color:rgba(255,255,255,.75);text-shadow:0 1px 2px rgba(0,0,0,.4)}
.lead{margin-top:22px}.display figure{margin-top:56px}.display .lead+figure{margin-top:44px}.cap{display:flex;justify-content:space-between;align-items:baseline;margin-top:16px;gap:24px}.cap h3{font-size:21px;flex:none}.cap p{font-size:15px;line-height:1.8;width:470px}
.size{padding-top:100px;padding-bottom:90px}.size-cmp{display:flex;align-items:flex-end;justify-content:center;gap:56px;margin-top:46px}.size-cmp figcaption{margin-top:12px;font-size:13px;color:var(--muted);line-height:1.5}.a3{border:1.5px dashed #b3ac9b;margin:0 auto}.flat{margin:0 auto;box-shadow:0 1px 2px rgba(0,0,0,.2),18px 26px 36px -10px rgba(0,0,0,.42)}
.legend{display:flex;flex-direction:column;gap:16px;text-align:left;padding-bottom:40px;font-size:14px;color:var(--muted)}.legend strong{display:block;font-family:'EB Garamond',serif;font-size:40px;color:var(--accent);font-weight:500;line-height:1.1;white-space:nowrap}
.items{display:grid;grid-template-columns:1fr 1fr 1fr;margin-top:48px;border-top:1px solid #3a3833}.items>div{padding:30px 22px 0 0}.items b{display:block;font-family:'EB Garamond',serif;font-size:30px;color:var(--accent-light);font-weight:400;margin-bottom:10px}.items h3{font-size:19px;margin-bottom:8px}.items p{font-size:14.5px;line-height:1.85}
.info .cols{display:flex;gap:46px}.info h2{width:240px;flex:none}.info-table{flex:1}.info dl{display:grid;grid-template-columns:110px 1fr;border-top:1.5px solid var(--ink)}.info dt,.info dd{padding:17px 0;border-bottom:1px solid var(--line);font-size:15.5px;line-height:1.5}.info dt{color:var(--muted)}.info dd{font-weight:500}.note{font-size:13px;color:var(--muted);line-height:1.7;margin-top:16px}
.care{padding:0 72px 100px}.care-box{border:1px solid var(--line);background:#fbfaf6;padding:34px 38px}.care-box h3{font-size:21px;color:var(--accent);margin-bottom:16px}.care-box ul{list-style:none;display:grid;gap:10px}.care-box li{font-size:15px;line-height:1.7;padding-left:18px;position:relative}.care-box li:before{content:'';position:absolute;left:0;top:11px;width:5px;height:5px;border-radius:50%;background:var(--accent)}
.faq{border-top:1.5px solid var(--ink);margin-top:40px}.faq div{padding:24px 0;border-bottom:1px solid var(--line)}.faq b{display:block;font-family:'Noto Serif KR',serif;font-size:18px;font-weight:600;margin-bottom:8px;line-height:1.5}.faq b:before{content:'Q.';font-family:'EB Garamond',serif;color:var(--accent);margin-right:10px;font-size:20px;font-weight:400}.faq p{font-size:15px;line-height:1.8;padding-left:30px}
.ending{padding:110px 72px 100px}.ending p{margin-top:18px;font-size:15px}
`;
