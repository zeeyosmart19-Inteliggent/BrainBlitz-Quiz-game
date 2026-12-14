/*!
 * PackMascots v1.2.0: 241 original cartoon characters (skins) for a browser game.
 * Single file, no dependencies, works in the browser (script tag) and Node (require).
 *
 *   PackMascots.CHARACTERS           -> [{id, number, name, pack, rarity, rarityName, rarityColor, price, ultra, packBackground}]
 *   PackMascots.RARITIES             -> tier table: price (coins) and roll weight (%)
 *   PackMascots.renderSVG(id, {background}) -> SVG string with an animated rarity background (pass {background:false} for a transparent skin)
 *   PackMascots.renderDataURL(id)    -> "data:image/svg+xml,..." for <img>, canvas or texture loaders
 *   PackMascots.rollRandom()         -> random character, weighted by rarity
 *   PackMascots.getById / getByRarity / getByPack
 *
 * Prices: Common 20, Uncommon 30, Rare 45, Epic 60, Legendary 75, Mythic 90, Ultra 100 coins.
 * Roll weights: Common 40, Uncommon 27, Rare 18, Epic 9.9, Legendary 4, Mythic 1, Ultra 0.1 (10x rarer than Mythic).
 *
 * How a character is built: each entry in PACKS is
 *   [name, body, color, color2, color3, ears, patterns, face, eyes, mouth, accessories, rarity, accent, (ultra) gradientEnd, auraColor, particleFx]
 * Ultra particle effects (keys of FX): embers, snow, stars, gems, coins, wisps, pixels, bolts, bubbles, petals, leaves, hearts, shuriken, crumbs.
 * Parts joined with "+" are layered. Part names are keys of BODIES, EAR, PAT, FACE, EYES, MOUTH and ACC below,
 * so new skins can be added by writing one line, and new parts by adding one function.
 */
const PackMascots=(function(){
"use strict";
const INK="#1b1b2f";
const SW=`stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
const op=o=>o<1?` fill-opacity="${o}"`:"";
const rt=(r,x,y)=>r?` transform="rotate(${r} ${x} ${y})"`:"";
const P=(d,f,x="")=>`<path d="${d}" fill="${f}" ${SW} ${x}/>`;
const Pn=(d,f,o=1)=>`<path d="${d}" fill="${f}"${op(o)}/>`;
const C=(x,y,r,f,x2="")=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${SW} ${x2}/>`;
const D=(x,y,r,f,o=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${op(o)}/>`;
const E=(x,y,rx,ry,f,r=0,x2="")=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${SW}${rt(r,x,y)} ${x2}/>`;
const Ed=(x,y,rx,ry,f,r=0,o=1)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}"${op(o)}${rt(r,x,y)}/>`;
const L=(d,w=4,c=INK,o=1)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${o<1?` stroke-opacity="${o}"`:""}/>`;
const Rr=(x,y,w,h,r,f,ro=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${SW}${rt(ro,x+w/2,y+h/2)}/>`;
const Rn=(x,y,w,h,r,f,o=1,ro=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"${op(o)}${rt(ro,x+w/2,y+h/2)}/>`;
const OL=(d,c,w=5)=>L(d,w+5)+L(d,w,c);
function hx(h){const n=parseInt(h.slice(1),16);return[n>>16,n>>8&255,n&255]}
function mix(h,t,f){const a=hx(h),b=hx(t);return"#"+a.map((v,i)=>("0"+Math.round(v+(b[i]-v)*f).toString(16)).slice(-2)).join("")}
const dk=(h,f)=>mix(h,"#000000",1-f), lt=(h,f)=>mix(h,"#ffffff",f);
const lum=h=>{const[r,g,b]=hx(h);return(.299*r+.587*g+.114*b)/255};
const both=fn=>[-1,1].map(fn).join("");
function cloud(pts,col){return pts.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="${p[2]}" fill="${INK}" stroke="${INK}" stroke-width="8"/>`).join("")+pts.map(p=>D(p[0],p[1],p[2],col)).join("")}
function spiky(cx,cy,R,r,n,f,rot=0){let d="";for(let i=0;i<n*2;i++){const a=rot+i*Math.PI/n,q=i%2?r:R;d+=(i?"L":"M")+(cx+Math.sin(a)*q).toFixed(1)+" "+(cy-Math.cos(a)*q).toFixed(1)}return P(d+"Z",f)}
function star4(x,y,r,c="#fff"){return Pn(`M${x} ${y-r}Q${x+r*.2} ${y-r*.2} ${x+r} ${y}Q${x+r*.2} ${y+r*.2} ${x} ${y+r}Q${x-r*.2} ${y+r*.2} ${x-r} ${y}Q${x-r*.2} ${y-r*.2} ${x} ${y-r}Z`,c)}
function starPath(cx,cy,R,r){const pts=[],f=p=>p[0].toFixed(1)+" "+p[1].toFixed(1);for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r:R;pts.push([cx+Math.cos(a)*q,cy+Math.sin(a)*q])}let d="";for(let i=0;i<10;i++){const p=pts[i];if(i%2==0){const v=pts[(i+9)%10],n=pts[(i+1)%10],a=[p[0]+(v[0]-p[0])*.22,p[1]+(v[1]-p[1])*.22],b=[p[0]+(n[0]-p[0])*.22,p[1]+(n[1]-p[1])*.22];d+=(i?"L":"M")+f(a)+"Q"+f(p)+" "+f(b)}else d+="L"+f(p)}return d+"Z"}
function wave(y,x0=-10,x1=130,a=3,st=8){let d=`M${x0} ${y}`;for(let x=x0,i=0;x<x1;x+=st,i++)d+=`Q${x+st/2} ${y+(i%2?a:-a)} ${x+st} ${y}`;return d}
const BODIES={
sq:{d:"M48 36H72Q96 36 96 60V82Q96 104 72 104H48Q24 104 24 82V60Q24 36 48 36Z",T:36,B:104,F:64,W:36,ex:13,ea:22,ey:50},
round:{d:"M60 34A36 36 0 1 1 59.99 34Z",T:34,B:106,F:66,W:36,ex:13,ea:20,ey:50},
tall:{d:"M60 24C80 24 90 36 90 54V84Q90 106 68 106H52Q30 106 30 84V54C30 36 40 24 60 24Z",T:24,B:106,F:58,W:30,ex:12,ea:16,ey:38},
wide:{d:"M44 46H76Q104 46 104 74V78Q104 104 78 104H42Q16 104 16 78V74Q16 46 44 46Z",T:46,B:104,F:70,W:44,ex:15,ea:26,ey:58},
egg:{d:"M60 26C82 26 96 56 96 76C96 96 80 106 60 106C40 106 24 96 24 76C24 56 38 26 60 26Z",T:26,B:106,F:68,W:32,ex:12,ea:14,ey:42},
tri:{d:"M60 28Q66 28 70 36L100 94Q104 104 92 104H28Q16 104 20 94L50 36Q54 28 60 28Z",T:30,B:104,F:76,W:26,ex:11,ea:8,ey:44},
ghost:{d:"M60 26C84 26 96 44 96 66V100Q90 110 84 102Q78 94 72 102Q66 110 60 102Q54 94 48 102Q42 110 36 102Q30 94 24 100V66C24 44 36 26 60 26Z",T:26,B:106,F:62,W:36,ex:13,ea:20,ey:40,nofeet:1},
blob:{d:"M60 30C88 30 100 50 100 72C100 96 84 106 60 106C36 106 20 96 20 72C20 50 32 30 60 30Z",T:30,B:106,F:68,W:38,ex:13,ea:21,ey:44},
star:{d:starPath(60,68,48,25),T:22,B:104,F:66,W:22,ex:10,ea:8,ey:42,nofeet:1}
};
const tri=(x,by,ty,hw,f,t=0)=>P(`M${x-hw} ${by}L${x+t-3} ${ty+3}Q${x+t} ${ty-3} ${x+t+3} ${ty+3}L${x+hw} ${by}Z`,f);
const triN=(x,by,ty,hw,f,t=0)=>Pn(`M${x-hw} ${by}L${x+t} ${ty}L${x+hw} ${by}Z`,f);
const wingP=(g,s,f)=>P(`M${60+s*(g.W-4)} ${g.F-6}Q${60+s*(g.W+18)} ${g.F-30} ${60+s*(g.W+32)} ${g.F-16}Q${60+s*(g.W+26)} ${g.F-6} ${60+s*(g.W+26)} ${g.F+2}Q${60+s*(g.W+18)} ${g.F-2} ${60+s*(g.W+14)} ${g.F+10}Q${60+s*(g.W+6)} ${g.F+4} ${60+s*(g.W-2)} ${g.F+12}Z`,f);
const featherW=(g,s,f,f2)=>P(`M${60+s*(g.W-4)} ${g.F-4}Q${60+s*(g.W+10)} ${g.F-34} ${60+s*(g.W+30)} ${g.F-30}Q${60+s*(g.W+26)} ${g.F-14} ${60+s*(g.W+20)} ${g.F-10}Q${60+s*(g.W+24)} ${g.F} ${60+s*(g.W+14)} ${g.F+4}Q${60+s*(g.W+16)} ${g.F+12} ${60+s*(g.W-2)} ${g.F+14}Z`,f)+L(`M${60+s*(g.W+6)} ${g.F-14}Q${60+s*(g.W+14)} ${g.F-20} ${60+s*(g.W+22)} ${g.F-24}`,3,f2);
const EAR={
cat:{b:g=>both(s=>{const x=60+s*g.ea;return tri(x,g.ey,g.T-12,12,g.c,s*4)+triN(x,g.ey-4,g.T-3,6,g.ci,s*3)})},
metalcat:{b:g=>both(s=>{const x=60+s*g.ea;return tri(x,g.ey,g.T-12,12,"#aab3c5",s*4)+triN(x,g.ey-4,g.T-3,6,"#ff4d6d",s*3)})},
fox:{b:g=>both(s=>{const x=60+s*g.ea;return tri(x,g.ey,g.T-22,13,g.c,s*6)+triN(x,g.ey-4,g.T-10,6.5,g.ci,s*4)})},
horse:{b:g=>both(s=>{const x=60+s*(g.ea-2);return tri(x,g.ey,g.T-14,8,g.c,s*4)+triN(x,g.ey-3,g.T-5,4,g.ci,s*3)})},
pig:{b:g=>both(s=>{const x=60+s*g.ea;return tri(x,g.ey,g.T-10,11,g.c,s*6)+triN(x,g.ey-4,g.T-2,6,dk(g.c,.85),s*4)})},
bear:{b:g=>both(s=>C(60+s*(g.ea+2),g.ey-10,11,g.c)+D(60+s*(g.ea+2),g.ey-10,6,g.ci))},
bearc2:{b:g=>both(s=>C(60+s*(g.ea+2),g.ey-10,11,g.c2))},
smallround:{b:g=>both(s=>C(60+s*(g.ea+2),g.ey-8,8,g.c)+D(60+s*(g.ea+2),g.ey-8,4,g.ci))},
mouse:{b:g=>both(s=>C(60+s*(g.ea+8),g.ey-12,17,g.c)+D(60+s*(g.ea+8),g.ey-12,11,"#ffc2d1"))},
koala:{b:g=>both(s=>C(60+s*(g.ea+10),g.ey-8,17,g.c)+D(60+s*(g.ea+10),g.ey-7,10,g.ci))},
bunny:{b:g=>both(s=>E(60+s*12,g.T-18,9,24,g.c,s*8)+Ed(60+s*12,g.T-16,4.5,16,"#ffc2d1",s*8))},
donkey:{b:g=>both(s=>E(60+s*14,g.T-14,8,22,g.c,s*18)+Ed(60+s*14,g.T-12,4,14,g.ci,s*18))},
llama:{b:g=>both(s=>E(60+s*(g.ea-1),g.T-8,7,16,g.c,s*14))},
deer:{b:g=>both(s=>E(60+s*(g.ea+12),g.ey-6,13,6.5,g.c,s*-25)+Ed(60+s*(g.ea+12),g.ey-6,7,3,g.ci,s*-25))},
sheepears:{b:g=>both(s=>E(60+s*(g.W+4),g.F-8,12,6,g.c,s*-15))},
cow:{b:g=>both(s=>E(60+s*(g.W+4),g.T+18,12,6.5,g.c,s*-20)+Ed(60+s*(g.W+4),g.T+18,7,3.5,"#ffb3c6",s*-20)+P(`M${60+s*(g.ea-5)} ${g.ey-2}Q${60+s*g.ea} ${g.T-12} ${60+s*(g.ea+9)} ${g.T-12}Q${60+s*(g.ea+4)} ${g.T-3} ${60+s*(g.ea+6)} ${g.ey}Z`,"#fff3d6"))},
tuft:{b:g=>both(s=>{const x=60+s*g.ea;return P(`M${x-9} ${g.ey}L${x+s*10} ${g.T-16}L${x+9} ${g.ey+2}Z`,dk(g.c,.85))})},
antlers:{b:g=>both(s=>OL(`M${60+s*12} ${g.T+6}L${60+s*20} ${g.T-14}M${60+s*19} ${g.T-8}L${60+s*32} ${g.T-14}M${60+s*20} ${g.T-14}L${60+s*16} ${g.T-26}M${60+s*27} ${g.T-11}L${60+s*31} ${g.T-22}`,g.c3))},
moose:{b:g=>both(s=>P(`M${60+s*16} ${g.T+8}Q${60+s*20} ${g.T-4} ${60+s*34} ${g.T-8}L${60+s*42} ${g.T-22}L${60+s*34} ${g.T-18}L${60+s*32} ${g.T-28}L${60+s*26} ${g.T-16}L${60+s*22} ${g.T-24}Q${60+s*14} ${g.T-8} ${60+s*8} ${g.T+8}Z`,"#e8c69a"))},
antenna:{b:g=>both(s=>L(`M${60+s*10} ${g.T+6}Q${60+s*14} ${g.T-8} ${60+s*22} ${g.T-14}`)+C(60+s*23,g.T-16,5.5,"#ffd23d"))},
antenna1:{b:g=>L(`M60 ${g.T+4}V${g.T-14}`)+C(60,g.T-18,6,"#ff4d6d")},
feelers:{b:g=>both(s=>L(`M${60+s*8} ${g.T+4}Q${60+s*14} ${g.T-20} ${60+s*36} ${g.T-26}`,3))},
horns:{b:g=>both(s=>P(`M${60+s*(g.ea-6)} ${g.ey}Q${60+s*(g.ea-2)} ${g.T-8} ${60+s*(g.ea+10)} ${g.T-18}Q${60+s*(g.ea+6)} ${g.T-4} ${60+s*(g.ea+7)} ${g.ey+2}Z`,"#fff3d6"))},
devil:{b:g=>both(s=>P(`M${60+s*(g.ea-5)} ${g.ey}Q${60+s*(g.ea-2)} ${g.T-4} ${60+s*(g.ea+6)} ${g.T-12}Q${60+s*(g.ea+5)} ${g.T} ${60+s*(g.ea+6)} ${g.ey+2}Z`,"#a8203a"))},
unicorn:{f:g=>P(`M53 ${g.T+6}L60 ${g.T-26}L67 ${g.T+6}Z`,"#ffe066")+L(`M55 ${g.T-2}L65 ${g.T-6}M57 ${g.T-11}L63 ${g.T-14}`,2.5)},
mane3:{f:g=>{const p=[[40,g.T+4,"#ff6b9a"],[48,g.T-3,"#ffb547"],[58,g.T-6,"#ffe066"],[68,g.T-4,"#7bdc6f"],[76,g.T+3,"#4dc9f6"]];return p.map(q=>`<circle cx="${q[0]}" cy="${q[1]}" r="8" fill="${INK}" stroke="${INK}" stroke-width="8"/>`).join("")+p.map(q=>D(q[0],q[1],8,q[2])).join("")}},
mane2:{f:g=>P(`M44 ${g.T+10}Q44 ${g.T-8} 54 ${g.T-6}Q58 ${g.T-18} 66 ${g.T-8}Q78 ${g.T-10} 76 ${g.T+10}Q60 ${g.T+2} 44 ${g.T+10}Z`,g.c3)},
fin:{b:g=>P(`M46 ${g.T+10}Q56 ${g.T-24} 78 ${g.T-22}Q68 ${g.T-8} 74 ${g.T+10}Z`,dk(g.c,.85))},
fins:{b:g=>both(s=>P(`M${60+s*(g.W-4)} ${g.F+6}Q${60+s*(g.W+18)} ${g.F+2} ${60+s*(g.W+14)} ${g.F+24}Q${60+s*(g.W+4)} ${g.F+22} ${60+s*(g.W-4)} ${g.F+20}Z`,dk(g.c,.85)))},
flippers:{b:g=>both(s=>P(`M${60+s*(g.W-4)} ${g.F+4}Q${60+s*(g.W+14)} ${g.F+12} ${60+s*(g.W+12)} ${g.F+32}Q${60+s*(g.W+2)} ${g.F+30} ${60+s*(g.W-4)} ${g.F+22}Z`,dk(g.c,.85)))},
spikes:{b:g=>[44,52,60,68,76].map((x,i)=>tri(x,g.T+12,g.T-(i==2?14:i%2?10:6),6,dk(g.c,.78))).join("")},
plates:{b:g=>[38,49,60,71,82].map((x,i)=>P(`M${x-7} ${g.T+14}L${x-6} ${g.T-(i==2?16:i%2?10:4)}L${x} ${g.T-(i==2?22:i%2?16:10)}L${x+6} ${g.T-(i==2?16:i%2?10:4)}L${x+7} ${g.T+14}Z`,g.c2)).join("")},
sail:{b:g=>P(`M30 ${g.T+12}Q32 ${g.T-30} 60 ${g.T-34}Q88 ${g.T-30} 90 ${g.T+12}Z`,g.c2)+L(`M45 ${g.T+8}L40 ${g.T-18}M60 ${g.T+6}V${g.T-28}M75 ${g.T+8}L80 ${g.T-18}`,3,dk(g.c2,.7))},
crest:{b:g=>P(`M56 ${g.T+8}Q60 ${g.T-14} 94 ${g.T-26}Q102 ${g.T-22} 96 ${g.T-14}Q74 ${g.T-6} 72 ${g.T+10}Z`,dk(g.c,.8))},
dome:{f:g=>P(`M${60-g.W+6} ${g.T+16}Q${60-g.W+8} ${g.T-14} 60 ${g.T-14}Q${60+g.W-8} ${g.T-14} ${60+g.W-6} ${g.T+16}Q60 ${g.T+6} ${60-g.W+6} ${g.T+16}Z`,dk(g.c,.85))+[[44,g.T+2],[60,g.T-6],[76,g.T+2]].map(p=>C(p[0],p[1],3.5,dk(g.c,.7),'stroke-width="2.5"')).join("")},
frill:{b:g=>both(s=>P(`M${60+s*(g.W-6)} ${g.F-16}Q${60+s*(g.W+24)} ${g.F-24} ${60+s*(g.W+22)} ${g.F+4}Q${60+s*(g.W+20)} ${g.F+22} ${60+s*(g.W-6)} ${g.F+16}Z`,g.c2)+L(`M${60+s*(g.W+2)} ${g.F}L${60+s*(g.W+18)} ${g.F-14}M${60+s*(g.W+2)} ${g.F}L${60+s*(g.W+18)} ${g.F+12}`,3,dk(g.c2,.7)))},
trifrill:{b:g=>P(`M${60-g.W-10} ${g.T+30}Q${60-g.W-6} ${g.T-20} 60 ${g.T-22}Q${60+g.W+6} ${g.T-20} ${60+g.W+10} ${g.T+30}Z`,g.c2)+[[24,g.T],[40,g.T-14],[60,g.T-18],[80,g.T-14],[96,g.T]].map(p=>D(p[0],p[1],4,dk(g.c2,.75))).join("")},
leaf:{f:g=>[-64,-32,0,32,64].map(a=>{const r=a*Math.PI/180;return E(60+Math.sin(r)*10,g.T-1-Math.cos(r)*5,5,11,"#4fbf5a",a)}).join("")+Rr(57,g.T-16,6,9,3,"#4fbf5a")},
stem:{f:g=>P(`M55 ${g.T+4}Q54 ${g.T-10} 60 ${g.T-14}L66 ${g.T-10}Q62 ${g.T-6} 64 ${g.T+4}Z`,"#6b4a2e")+P(`M64 ${g.T-6}Q76 ${g.T-16} 84 ${g.T-6}Q74 ${g.T} 64 ${g.T-6}Z`,"#4fbf5a")},
elephant:{b:g=>both(s=>E(60+s*(g.W+6),g.F-2,16,22,g.c,s*-12)+Ed(60+s*(g.W+6),g.F-2,9,14,"#ffc2d1",s*-12))},
mane:{b:g=>spiky(60,(g.T+g.B)/2,54,44,12,g.c3)},
quills:{b:g=>spiky(60,(g.T+g.B)/2-4,52,40,14,"#8a5a3c")},
puffspikes:{b:g=>spiky(60,(g.T+g.B)/2,47,38,14,"#ffe9a0")},
sunrays:{b:g=>spiky(60,(g.T+g.B)/2,56,40,12,"#ffb020")},
monkey:{b:g=>both(s=>C(60+s*(g.W+4),g.F,11,g.c)+D(60+s*(g.W+4),g.F,6,g.c2))},
wool:{f:g=>cloud([[38,g.T+6,11],[48,g.T-2,12],[60,g.T-5,13],[72,g.T-2,12],[82,g.T+6,11]],"#fffaf0")},
fur:{f:g=>cloud([[50,g.T+2,8],[60,g.T-3,9],[70,g.T+2,8]],"#ffffff")},
mohawk:{f:g=>P(`M46 ${g.T+8}L44 ${g.T-14}L52 ${g.T-4}L56 ${g.T-22}L62 ${g.T-6}L68 ${g.T-20}L70 ${g.T-2}L78 ${g.T-12}L76 ${g.T+8}Z`,g.c3)},
bolts:{b:g=>both(s=>Rr(60+s*(g.W+3)-6,g.F+14,12,9,2,"#aab3c5"))},
batwings:{b:g=>both(s=>wingP(g,s,dk(g.c,.75)))},
wings:{b:g=>both(s=>featherW(g,s,"#ffffff","#c9d8ea"))},
flamewings:{b:g=>both(s=>featherW(g,s,"#ffb020","#ff6a1f"))},
fairywings:{b:g=>both(s=>E(60+s*(g.W+10),g.F-16,13,20,"#bfefff",s*-35,'fill-opacity=".75"')+E(60+s*(g.W+6),g.F+8,9,12,"#ffd1f0",s*30,'fill-opacity=".75"'))},
tentacles:{nf:1,b:g=>[34,48,72,86].map(x=>{const s=x<60?-1:1,d=`M${x} ${g.B-10}Q${x+s*2} ${g.B+6} ${x+s*12} ${g.B+8}`;return L(d,15)+L(d,8,g.c)}).join("")},
jelly:{nf:1,b:g=>[42,54,66,78].map(x=>{const d=`M${x} ${g.B-6}Q${x-5} ${g.B+4} ${x} ${g.B+10}Q${x+5} ${g.B+16} ${x} ${g.B+20}`;return L(d,9)+L(d,4,lt(g.c,.35))}).join("")},
claws:{b:g=>both(s=>{const x=60+s*(g.W+10),y=g.F-12,d=`M${60+s*(g.W-4)} ${g.F+10}Q${x} ${g.F+8} ${x} ${y+6}`;return L(d,11)+L(d,5,g.c)+C(x,y,11,g.c)+L(`M${x} ${y+1}L${x+s*5} ${y-10}`,3.5)})},
spout:{b:g=>L(`M60 ${g.T+4}V${g.T-10}`,6,"#8fd8ff")+P(`M60 ${g.T-8}Q48 ${g.T-14} 44 ${g.T-24}Q54 ${g.T-20} 60 ${g.T-12}Q66 ${g.T-20} 76 ${g.T-24}Q72 ${g.T-14} 60 ${g.T-8}Z`,"#8fd8ff")},
narhorn:{b:g=>P(`M55 ${g.T+8}L62 ${g.T-30}L67 ${g.T+8}Z`,"#fff6d6")+L(`M57 ${g.T-2}L66 ${g.T-6}M59 ${g.T-14}L64 ${g.T-17}`,2.5)},
lure:{b:g=>L(`M60 ${g.T+2}Q62 ${g.T-16} 80 ${g.T-18}`)+D(81,g.T-16,11,"#ffe566",.35)+C(81,g.T-16,6,"#ffe566")},
manta:{b:g=>both(s=>P(`M${60+s*(g.W-6)} ${g.F-12}L${60+s*(g.W+22)} ${g.F+2}L${60+s*(g.W-4)} ${g.F+22}Z`,dk(g.c,.9)))},
gills:{b:g=>both(s=>[-1,0,1].map(i=>E(60+s*(g.W+6),g.F-8+i*10,10,4,g.c2,s*i*-25)).join(""))},
squidtop:{b:g=>P(`M${60-g.W-4} ${g.T+20}L60 ${g.T-20}L${60+g.W+4} ${g.T+20}Z`,dk(g.c,.88))},
giraffe:{b:g=>both(s=>OL(`M${60+s*8} ${g.T+4}V${g.T-12}`,dk(g.c,.8))+C(60+s*8,g.T-14,5,g.c3)+E(60+s*(g.ea+8),g.ey-6,11,5.5,g.c,s*-20))},
parrotcrest:{f:g=>[["#ff4d4d",-24],["#4dc9f6",0],["#ffe066",24]].map(q=>E(60+q[1]/4,g.T-6,5,13,q[0],q[1])).join("")},
chicktuft:{f:g=>P(`M56 ${g.T+4}Q52 ${g.T-10} 58 ${g.T-12}Q58 ${g.T-4} 60 ${g.T+2}Q62 ${g.T-14} 68 ${g.T-10}Q64 ${g.T-2} 64 ${g.T+4}Z`,dk(g.c,.9))},
comb:{f:g=>cloud([[52,g.T-1,6],[60,g.T-6,7],[68,g.T-1,6]],"#ff4d4d")},
tailfan:{b:g=>{const cy=(g.T+g.B)/2;return[-75,-50,-25,0,25,50,75].map((a,i)=>{const r=a*Math.PI/180;return E(60+Math.sin(r)*42,cy-Math.cos(r)*42,10,20,["#ff7a3d","#ffd23d","#a85a2f"][i%3],a)}).join("")}},
goat:{b:g=>both(s=>P(`M${60+s*8} ${g.T+6}Q${60+s*14} ${g.T-18} ${60+s*30} ${g.T-14}Q${60+s*18} ${g.T-8} ${60+s*18} ${g.T+8}Z`,"#c9b8a0")+E(60+s*(g.ea+10),g.ey-2,11,5.5,g.c,s*-15))},
tail:{b:g=>P(`M${60+g.W-8} ${g.B-10}Q${60+g.W+30} ${g.B-6} ${60+g.W+22} ${g.T+10}Q${60+g.W+12} ${g.T-8} ${60+g.W+4} ${g.T+14}Q${60+g.W+16} ${g.F} ${60+g.W-10} ${g.F+10}Z`,dk(g.c,.9))},
skunktail:{b:g=>P(`M${60+g.W-8} ${g.B-10}Q${60+g.W+30} ${g.B-6} ${60+g.W+22} ${g.T+10}Q${60+g.W+12} ${g.T-8} ${60+g.W+4} ${g.T+14}Q${60+g.W+16} ${g.F} ${60+g.W-10} ${g.F+10}Z`,g.c)+L(`M${60+g.W+6} ${g.B-14}Q${60+g.W+20} ${g.F} ${60+g.W+12} ${g.T+8}`,6,"#fff")},
beavertail:{b:g=>E(60+g.W+8,g.B-4,18,9,"#6b4a2e",-25)+L(`M${60+g.W} ${g.B-8}L${60+g.W+18} ${g.B-2}M${60+g.W+6} ${g.B-12}L${60+g.W+12} ${g.B+4}`,2,"#4a3020")},
shell:{b:g=>C(60+g.W-2,g.F-8,22,"#ff9f6b")+L(`M${60+g.W-2} ${g.F-8}m0 0a5 5 0 1 1 6 4a10 10 0 1 1 -14 -10a15 15 0 1 1 22 16`,3.5)},
goblin:{b:g=>both(s=>P(`M${60+s*(g.W-4)} ${g.F-12}L${60+s*(g.W+22)} ${g.F-22}L${60+s*(g.W-2)} ${g.F+6}Z`,g.c)+triN(0,0,0,0,"none"))},
pointy:{b:g=>both(s=>P(`M${60+s*(g.W-4)} ${g.F-10}L${60+s*(g.W+12)} ${g.F-18}L${60+s*(g.W-2)} ${g.F+4}Z`,g.c))},
spiderlegs:{b:g=>both(s=>[0,1,2,3].map(i=>{const y=g.F-8+i*10;return L(`M${60+s*(g.W-6)} ${y}Q${60+s*(g.W+14)} ${y-12} ${60+s*(g.W+20)} ${y+8}`,5)}).join(""))},
crestfeather:{f:g=>[[52,-20],[60,0],[68,20]].map(q=>E(q[0],g.T-4,4.5,12,g.c3,q[1])).join("")},
pterocrest:{b:g=>P(`M58 ${g.T+8}Q40 ${g.T-6} 18 ${g.T-14}Q32 ${g.T+4} 50 ${g.T+16}Z`,dk(g.c,.8))},
toast:{b:g=>Rr(34,g.T-16,22,26,9,"#f4d39a",-8)+Rr(62,g.T-18,22,26,9,"#f4d39a",8)},
tvantenna:{b:g=>L(`M60 ${g.T+4}L46 ${g.T-16}M60 ${g.T+4}L74 ${g.T-16}`)+C(46,g.T-17,4,"#ffd23d")+C(74,g.T-17,4,"#ffd23d")},
gear:{b:g=>spiky(60,g.T+4,28,22,10,"#aab3c5")+D(60,g.T-6,0,"#fff")},
propellers:{b:g=>both(s=>L(`M${60+s*22} ${g.T+8}V${g.T-6}`)+E(60+s*22,g.T-8,16,4,"#d9dfe8"))},
bolt:{f:g=>P(`M66 ${g.T-26}L48 ${g.T+2}L60 ${g.T+2}L52 ${g.T+18}L76 ${g.T-6}L63 ${g.T-6}Z`,"#ffe566")},
pins:{b:g=>both(s=>[g.F-10,g.F+2,g.F+14].map(y=>Rr(60+s*(g.W+3)-6,y-3,12,6,1,"#c9d2e0")).join(""))},
earpods:{b:g=>both(s=>Rr(60+s*(g.W+3)-6,g.F-12,12,24,6,"#aab3c5"))},
panels:{b:g=>both(s=>L(`M${60+s*g.W} ${g.F}H${60+s*(g.W+10)}`)+Rr(s<0?60-g.W-28:60+g.W+10,g.F-16,18,32,3,"#4d8bff")+L(`M${s<0?60-g.W-19:60+g.W+19} ${g.F-16}V${g.F+16}M${s<0?60-g.W-28:60+g.W+10} ${g.F}h18`,2,"#bfe0ff"))},
comettail:{b:g=>P(`M${60-g.W+8} ${g.F-24}Q10 ${g.F-44} -6 ${g.F-36}Q10 ${g.F-22} 0 ${g.F-6}Q18 ${g.F} 6 ${g.F+16}Q26 ${g.F+12} ${60-g.W+8} ${g.F+22}Z`,"#bfefff")},
rocket:{nf:1,b:g=>both(s=>P(`M${60+s*(g.W-4)} ${g.B-32}Q${60+s*(g.W+16)} ${g.B-22} ${60+s*(g.W+14)} ${g.B+4}L${60+s*(g.W-4)} ${g.B-8}Z`,g.c2))+P(`M48 ${g.B-4}Q52 ${g.B+18} 60 ${g.B+24}Q68 ${g.B+18} 72 ${g.B-4}Z`,"#ffb020"),f:g=>P(`M${60-g.W+4} ${g.T+20}Q${60-g.W+10} ${g.T-4} 60 ${g.T-12}Q${60+g.W-10} ${g.T-4} ${60+g.W-4} ${g.T+20}Q60 ${g.T+12} ${60-g.W+4} ${g.T+20}Z`,g.c2)},
stick:{nf:1,b:g=>Rr(54,g.B-12,12,26,6,"#e8c69a")},
frogeyes:{f:g=>both(s=>C(60+s*15,g.T+2,12,g.c)+C(60+s*15,g.T+2,7.5,"#fff")+D(60+s*15,g.T+3,4,INK)+D(60+s*15+2,g.T,1.5,"#fff"))}
};
const PAT={
belly:g=>Ed(60,g.B-12,g.W*.62,22,g.c2),
face:g=>Ed(60,g.F+5,g.W-7,21,g.c2),
muzzle:g=>Ed(60,g.F+13,14,10,g.c2),
foxface:g=>Pn(`M-10 ${g.F-4}Q44 ${g.F-2} 60 ${g.F+8}Q76 ${g.F-2} 130 ${g.F-4}V140H-10Z`,g.c2),
huskymask:g=>Pn(`M-10 ${g.F+4}Q40 ${g.F+4} 50 ${g.F-6}L60 ${g.F-18}L70 ${g.F-6}Q80 ${g.F+4} 130 ${g.F+4}V140H-10Z`,g.c2),
speckle:g=>[[40,g.F+24],[52,g.F+30],[66,g.F+28],[78,g.F+22],[46,g.T+14],[74,g.T+12],[60,g.F+36]].map(p=>L(`M${p[0]-3} ${p[1]}L${p[0]} ${p[1]+3}L${p[0]+3} ${p[1]}`,2.5,g.c3)).join(""),
icing:g=>L(wave(g.T+9,10,110,3,8),3.5,"#fff")+L(wave(g.B-9,10,110,3,8),3.5,"#fff"),
shine:g=>L(`M${60-g.W+8} ${g.T+30}L${60-g.W+24} ${g.T+14}M${60-g.W+12} ${g.T+42}L${60-g.W+20} ${g.T+34}`,4,"#fff",.85),
aurora:g=>L(`M-10 ${g.T+16}Q30 ${g.T+6} 60 ${g.T+18}T130 ${g.T+14}`,10,g.c2,.6)+L(`M-10 ${g.B-16}Q30 ${g.B-26} 60 ${g.B-14}T130 ${g.B-18}`,8,"#fff",.5),
cowspots:g=>Ed(28,g.T+12,12,10,g.c3)+Ed(90,g.B-16,12,14,g.c3)+Ed(72,g.T+3,10,7,g.c3)+Ed(32,g.B-8,8,6,g.c3),
tabby:g=>L(`M54 ${g.T+3}L56 ${g.T+13}M60 ${g.T+1}V${g.T+15}M66 ${g.T+3}L64 ${g.T+13}`,4,g.c3)+both(s=>L(`M${60+s*(g.W+4)} ${g.F+12}H${60+s*(g.W-8)}M${60+s*(g.W+4)} ${g.F+20}H${60+s*(g.W-6)}`,4,g.c3)),
eyespot:g=>Ed(60+g.ex,g.F-1,11,12,g.c3),
fawnspots:g=>[[38,g.T+10],[50,g.T+4],[72,g.T+6],[84,g.T+14],[30,g.F+20],[90,g.F+18]].map(p=>D(p[0],p[1],3,"#fff",.9)).join(""),
stripe:g=>Pn(`M50 -10Q50 ${g.F-18} 60 ${g.F-10}Q70 ${g.F-18} 70 -10Z`,g.c2),
owlface:g=>Ed(60-g.ex,g.F,12.5,13,g.c2)+Ed(60+g.ex,g.F,12.5,13,g.c2),
chipstripes:g=>both(s=>L(`M${60+s*(g.ex+4)} ${g.T}Q${60+s*(g.ex+8)} ${g.F-12} ${60+s*(g.ex+15)} ${g.F-6}`,4,g.c3))+L(`M60 ${g.T-4}V${g.F-14}`,4,g.c3),
mask:g=>Pn(`M-10 ${g.F-9}Q60 ${g.F-15} 130 ${g.F-9}V${g.F+7}Q76 ${g.F+12} 60 ${g.F+3}Q44 ${g.F+12} -10 ${g.F+7}Z`,g.c3),
tiger:g=>both(s=>[g.T+16,g.F+10,g.F+26].map(y=>Pn(`M${60+s*(g.W+6)} ${y-5}L${60+s*(g.W-12)} ${y}L${60+s*(g.W+6)} ${y+5}Z`,g.c3)).join(""))+[[48,8],[60,14],[72,8]].map(q=>Pn(`M${q[0]-4} ${g.T-4}L${q[0]} ${g.T+q[1]}L${q[0]+4} ${g.T-4}Z`,g.c3)).join(""),
zebra:g=>both(s=>[g.T+10,g.T+22,g.F+12,g.F+24,g.F+36].map(y=>Pn(`M${60+s*(g.W+6)} ${y-4}Q${60+s*(g.W-6)} ${y} ${60+s*(g.W-14)} ${y+2}Q${60+s*(g.W-4)} ${y+4} ${60+s*(g.W+6)} ${y+5}Z`,g.c3)).join(""))+[[50,10],[60,16],[70,10]].map(q=>Pn(`M${q[0]-3} ${g.T-4}L${q[0]} ${g.T+q[1]}L${q[0]+3} ${g.T-4}Z`,g.c3)).join(""),
giraffe:g=>[[38,g.T+14,7],[80,g.T+20,8],[36,g.B-18,8],[84,g.B-14,7],[60,g.T+5,5]].map(p=>Rn(p[0]-p[2],p[1]-p[2],p[2]*2,p[2]*2,p[2]*.6,g.c3,1,20)).join(""),
leopard:g=>[[38,g.T+14],[80,g.T+12],[32,g.F+22],[88,g.F+20],[58,g.T+4],[46,g.B-8],[74,g.B-10]].map(p=>L(`M${p[0]-4} ${p[1]-2}Q${p[0]} ${p[1]-6} ${p[0]+4} ${p[1]-2}M${p[0]-4} ${p[1]+2}Q${p[0]} ${p[1]+5} ${p[0]+3} ${p[1]+2}`,2.8,g.c3)).join(""),
panda:g=>both(s=>Ed(60+s*g.ex,g.F+1,9.5,12,g.c2,s*-25)),
monkeyface:g=>Pn(`M60 ${g.F-6}C54 ${g.F-18} ${60-g.W+2} ${g.F-16} ${60-g.W+4} ${g.F+2}C${60-g.W+6} ${g.F+22} 48 ${g.F+28} 60 ${g.F+28}C72 ${g.F+28} ${60+g.W-6} ${g.F+22} ${60+g.W-4} ${g.F+2}C${60+g.W-2} ${g.F-16} 66 ${g.F-18} 60 ${g.F-6}Z`,g.c2),
meerkat:g=>both(s=>Ed(60+s*g.ex,g.F+1,8.5,10,g.c3,s*-15)),
slothface:g=>Ed(60,g.F+4,g.W-6,20,g.c2)+both(s=>Ed(60+s*g.ex,g.F+2,10,5.5,g.c3,s*-20)),
frosting:g=>{let o=Rn(-10,-30,140,g.T+48,0,g.c2);for(let x=18;x<=102;x+=12)o+=D(x,g.T+18,7,g.c2);[[32,16],[60,18],[88,14]].forEach(q=>o+=Rn(q[0]-5,g.T+16,10,q[1],5,g.c2));const sp=["#ff4d6d","#4dc9f6","#ffe066","#7bdc6f","#ffffff"];[[38,g.T+6,20],[50,g.T+12,-30],[66,g.T+5,50],[78,g.T+12,-10],[56,g.T+2,80],[86,g.T+5,30],[30,g.T+14,-60]].forEach((p,i)=>o+=Rn(p[0]-4,p[1]-1.5,8,3,1.5,sp[i%5],1,p[2]));return o},
wrapper:g=>Rn(-10,g.F+24,140,60,0,g.c2)+[30,42,54,66,78,90].map(x=>L(`M${x} ${g.F+26}L${x+2} 140`,3,dk(g.c2,.8))).join("")+L(`M-10 ${g.F+24}H130`),
crust:g=>`<path d="${g.d}" fill="${g.c2}" transform="translate(60 ${(g.T+g.B)/2}) scale(.8) translate(-60 ${-(g.T+g.B)/2})"/>`,
holes:g=>[[32,g.T+14,6],[86,g.T+22,8],[80,g.B-12,5],[36,g.B-16,7],[60,g.T+6,4]].map(p=>Ed(p[0],p[1],p[2],p[2]*.8,g.c3)).join(""),
pizza:g=>Rn(-10,g.B-12,140,30,0,g.c3)+L(`M-10 ${g.B-12}H130`,3,dk(g.c3,.75))+[[60,g.T+20,6],[38,g.B-22,5],[82,g.B-22,5]].map(p=>D(p[0],p[1],p[2],g.c2)+D(p[0]-1.5,p[1]-1,1.2,dk(g.c2,.7))+D(p[0]+2,p[1]+1.5,1,dk(g.c2,.7))).join(""),
burger:g=>[[44,g.T+8,20],[60,g.T+5,-10],[76,g.T+9,30],[52,g.T+15,-40],[68,g.T+15,10]].map(p=>Ed(p[0],p[1],3,1.6,"#fff3d6",p[2])).join("")+Rn(-10,g.F+29,140,10,0,"#7a3f1f")+L(wave(g.F+27,-10,130,2,6),5,"#6fd65f")+Pn(`M-10 ${g.F+23}H130V${g.F+27}L80 ${g.F+27}L74 ${g.F+33}L68 ${g.F+27}H40L34 ${g.F+32}L28 ${g.F+27}H-10Z`,"#ffd23d")+L(`M-10 ${g.F+39}H130`,3),
sushi:g=>Pn(`M-10 -30H130V${g.T+14}Q100 ${g.T+20} 80 ${g.T+12}Q60 ${g.T+20} 40 ${g.T+12}Q20 ${g.T+20} -10 ${g.T+14}Z`,g.c2)+L(`M30 ${g.T}L40 ${g.T+10}M54 ${g.T-2}L64 ${g.T+10}M78 ${g.T}L88 ${g.T+10}`,3,"#ffe3d6")+Rn(-10,g.B-14,140,9,0,g.c3),
rainbow:g=>["#ff6b9a","#ffb547","#ffe066","#7bdc6f","#4dc9f6"].map((c,i)=>Rn(-10,g.F+24+i*4,140,4,0,c)).join(""),
chips:g=>[[34,g.T+16],[82,g.T+12],[60,g.T+6],[30,g.B-22],[88,g.B-20],[46,g.B-8],[74,g.B-7]].map(p=>Pn(`M${p[0]-3} ${p[1]-3}L${p[0]+3} ${p[1]-2}L${p[0]+2} ${p[1]+3}L${p[0]-3} ${p[1]+2}Z`,g.c3)).join(""),
waffle:g=>[32,46,74,88].map(x=>L(`M${x} -10V140`,4,g.c3,.8)).join("")+[g.T+12,g.B-12].map(y=>L(`M-10 ${y}H130`,4,g.c3,.8)).join(""),
stack:g=>[g.F+20,g.F+28].map(y=>L(`M-10 ${y}Q60 ${y+4} 130 ${y}`,3,dk(g.c,.72))).join("")+Rn(-10,-30,140,g.T+40,0,g.c2)+[[24,8],[60,6],[96,10]].map(q=>Rn(q[0]-5,g.T+6,10,q[1]+4,5,g.c2)).join(""),
popcornbox:g=>Rn(-10,g.F+26,140,60,0,"#ffffff")+[24,44,64,84].map(x=>Rn(x,g.F+26,10,60,0,"#ff4d4d")).join("")+L(`M-10 ${g.F+26}H130`),
seeds:g=>[[34,g.T+18],[48,g.T+8],[74,g.T+8],[86,g.T+18],[30,g.F+18],[90,g.F+18],[44,g.B-10],[60,g.B-6],[76,g.B-10]].map(p=>Ed(p[0],p[1],1.8,3,g.c3,15)).join(""),
melon:g=>Rn(-10,g.B-12,140,30,0,g.c2)+Rn(-10,g.B-15,140,4,0,"#e8ffd8")+[[30,g.T+14],[44,g.T+6],[76,g.T+6],[90,g.T+14],[26,g.F+18],[94,g.F+18]].map(p=>Ed(p[0],p[1],2,3.2,g.c3)).join(""),
avocado:g=>Ed(60,g.F+8,g.W-7,(g.B-g.T)/2-6,g.c2)+C(60,g.B-12,9,g.c3)+D(57,g.B-15,2.5,"#fff",.6),
yolk:g=>E(60,g.F+5,22,19,g.c2)+Ed(50,g.F-4,5,3,"#fff",-25,.7),
poptop:g=>Rn(-10,g.F+24,140,60,0,g.c2)+L(wave(g.F+24,-10,130,2.5,8),3),
boba:g=>Rn(-10,-30,140,g.T+42,0,g.c2)+L(`M-10 ${g.T+12}H130`,3)+[[40,g.B-14],[52,g.B-12],[64,g.B-14],[76,g.B-12],[46,g.B-5],[58,g.B-4],[70,g.B-5],[82,g.B-6],[34,g.B-6]].map(p=>D(p[0],p[1],4.5,g.c3)+D(p[0]-1.4,p[1]-1.6,1.2,"#fff",.7)).join(""),
pumpkin:g=>L(`M44 ${g.T+2}Q32 ${(g.T+g.B)/2} 44 ${g.B}`,3,g.c3)+L(`M76 ${g.T+2}Q88 ${(g.T+g.B)/2} 76 ${g.B}`,3,g.c3)+L(`M28 ${g.T+8}Q14 ${(g.T+g.B)/2} 28 ${g.B-2}`,3,g.c3)+L(`M92 ${g.T+8}Q106 ${(g.T+g.B)/2} 92 ${g.B-2}`,3,g.c3),
widowpeak:g=>Pn(`M-10 -30H130V${g.T+14}Q84 ${g.T+10} 60 ${g.T+26}Q36 ${g.T+10} -10 ${g.T+14}Z`,g.c2)+L(`M74 ${g.T+4}Q84 ${g.T+2} 90 ${g.T+8}`,2.5,"#ffffff",.4),
wraps:g=>[[g.T+8,-6],[g.T+19,5],[g.F+17,-4],[g.F+28,6],[g.B-5,-3]].map(q=>L(`M-10 ${q[0]-q[1]}L130 ${q[0]+q[1]}`,4,g.c3)).join(""),
stitches:g=>L(`M34 ${g.T+14}L54 ${g.T+6}`,3)+L(`M38 ${g.T+9}L40 ${g.T+16}M44 ${g.T+7}L46 ${g.T+14}M50 ${g.T+5}L52 ${g.T+12}`,2.5),
patch:g=>Rn(70,g.B-26,18,16,3,g.c3,1,-10)+L(`M70 ${g.B-24}l3 2M74 ${g.B-12}l3 -2M86 ${g.B-28}l-1 4`,2),
flattop:g=>Pn(`M-10 -30H130V${g.T+12}L100 ${g.T+16}L90 ${g.T+11}L80 ${g.T+16}L70 ${g.T+11}L60 ${g.T+16}L50 ${g.T+11}L40 ${g.T+16}L30 ${g.T+11}L20 ${g.T+16}L-10 ${g.T+12}Z`,g.c2),
veins:g=>L(`M${60-g.W} ${g.T+24}Q${60-g.W+8} ${g.T+28} ${60-g.W+12} ${g.T+20}M${60+g.W} ${g.B-24}Q${60+g.W-8} ${g.B-28} ${60+g.W-14} ${g.B-20}M${60+g.W-4} ${g.T+14}Q${60+g.W-10} ${g.T+16} ${60+g.W-12} ${g.T+10}`,2.5,g.c3),
slime:g=>D(36,g.B-22,5,"#fff",.45)+D(84,g.T+22,4,"#fff",.45)+D(78,g.B-14,3,"#fff",.45)+D(44,g.T+12,2.5,"#fff",.45),
armor:g=>[[30,g.T+10],[46,g.T+4],[60,g.T+2],[74,g.T+4],[90,g.T+10],[22,g.B-14],[98,g.B-14]].map(p=>E(p[0],p[1],7,5,g.c2,0,'stroke-width="2.5"')).join(""),
raptorstripes:g=>[44,60,76].map(x=>L(`M${x} -10L${x-5} ${g.T+16}`,5,g.c3)).join(""),
dinospots:g=>[[34,g.T+18,5],[84,g.T+16,6],[30,g.B-16,4],[90,g.B-18,5],[60,g.T+6,4]].map(p=>Ed(p[0],p[1],p[2],p[2]*.8,dk(g.c,.82))).join(""),
lightdots:g=>[[60,g.T+12,3],[42,g.F+20,3],[78,g.F+20,3],[60,g.B-8,2.5]].map(p=>D(p[0],p[1],p[2],g.c2)).join(""),
cracks:g=>L(`M${60-g.W} ${g.T+18}L${60-g.W+10} ${g.T+22}L${60-g.W+14} ${g.T+14}M${60+g.W} ${g.B-20}L${60+g.W-10} ${g.B-16}L${60+g.W-12} ${g.B-26}M62 ${g.T-2}L58 ${g.T+8}L64 ${g.T+12}`,2.5,g.c3),
panel:g=>L(`M-10 ${g.B-16}H130`,3,dk(g.c,.72))+[[60-g.W+9,g.T+9],[60+g.W-9,g.T+9],[60-g.W+9,g.B-8],[60+g.W-9,g.B-8]].map(p=>D(p[0],p[1],2.2,dk(g.c,.6))).join(""),
screen:g=>Rr(60-g.W+7,g.F-14,2*(g.W-7),33,12,"#1f2440"),
vents:g=>[46,56,66,76].map(x=>L(`M${x} ${g.B-14}V${g.B-6}`,3,dk(g.c,.65))).join(""),
circuit:g=>L(`M-10 ${g.T+14}H34V${g.T+4}M86 -10V${g.T+12}H130M-10 ${g.B-14}H40V${g.B-4}M130 ${g.B-18}H84V${g.B}`,3,g.c3)+[[34,g.T+4],[86,g.T+12],[40,g.B-4],[84,g.B]].map(p=>D(p[0],p[1],3,g.c3)).join(""),
glitch:g=>Rn(-10,g.T+10,90,5,0,"#ff4dd2",.6)+Rn(40,g.F+22,90,5,0,"#4dfff0",.6)+Rn(-10,g.B-10,70,4,0,"#ffe066",.7),
rust:g=>[[32,g.T+16,8,6],[86,g.F+20,7,9],[44,g.B-10,6,4],[80,g.T+8,5,4]].map(p=>Ed(p[0],p[1],p[2],p[3],g.c3,20)).join(""),
neon:g=>L(`M${60-g.W+8} ${g.T+24}Q60 ${g.T+4} ${60+g.W-8} ${g.T+24}`,7,g.c3,.35)+L(`M${60-g.W+8} ${g.T+24}Q60 ${g.T+4} ${60+g.W-8} ${g.T+24}`,3,g.c3)+L(`M${60-g.W+10} ${g.B-12}H${60+g.W-10}`,3,g.c3),
halfmetal:g=>Rn(60,-30,80,200,0,"#aab3c5")+L(`M60 -10V140`,3)+[[70,g.T+10],[86,g.T+20],[72,g.B-10],[88,g.B-18]].map(p=>D(p[0],p[1],2,"#6a7488")).join(""),
core:g=>D(60,g.B-10,12,"#ffe9a0",.5)+C(60,g.B-10,7,"#fff3c2")+D(60,g.B-10,3,g.c3),
craters:g=>[[36,g.T+16,7],[84,g.T+20,5],[80,g.B-14,8],[40,g.B-12,5],[60,g.T+5,4]].map(p=>Ed(p[0],p[1],p[2],p[2]*.85,g.c3)+Ed(p[0]+1,p[1]+1,p[2]*.6,p[2]*.5,dk(g.c3,.9))).join(""),
planetbands:g=>[g.T+12,g.F+24,g.B-8].map(y=>L(`M-10 ${y}Q60 ${y+5} 130 ${y}`,5,g.c3)).join(""),
nebula:g=>Ed(36,g.T+18,18,12,g.c2,-20,.55)+Ed(86,g.B-18,16,12,g.c2,25,.55)+Ed(60,g.B-6,14,8,"#7fd8ff",0,.4),
stars:g=>[[34,g.T+14,4],[84,g.T+18,3],[78,g.B-16,4],[38,g.B-14,3],[60,g.T+6,2.5],[92,g.F+10,2.5]].map(p=>star4(p[0],p[1],p[2])).join(""),
sparkles:g=>[[34,g.T+14,4],[84,g.T+18,3],[78,g.B-14,4],[40,g.B-12,3]].map(p=>star4(p[0],p[1],p[2])).join(""),
earth:g=>Pn(`M24 ${g.T+20}Q34 ${g.T+6} 46 ${g.T+12}Q44 ${g.T+24} 34 ${g.T+30}Q26 ${g.T+28} 24 ${g.T+20}Z`,g.c2)+Pn(`M78 ${g.T+8}Q94 ${g.T+10} 96 ${g.T+24}Q86 ${g.T+28} 80 ${g.T+20}Z`,g.c2)+Pn(`M70 ${g.B-18}Q86 ${g.B-24} 92 ${g.B-12}Q80 ${g.B-4} 70 ${g.B-18}Z`,g.c2)+Pn(`M30 ${g.B-16}Q40 ${g.B-20} 46 ${g.B-10}Q36 ${g.B-4} 30 ${g.B-16}Z`,g.c2),
swirl:g=>{const cy=(g.T+g.B)/2;return L(`M30 ${cy}A30 30 0 0 1 84 ${cy-20}M90 ${cy+4}A30 30 0 0 1 36 ${cy+22}`,5,g.c3,.8)},
paintdots:g=>[[34,g.T+16,"#ff4d6d"],[84,g.T+20,"#4d8bff"],[80,g.B-14,"#7bdc6f"],[40,g.B-12,"#c36bff"]].map(p=>Ed(p[0],p[1],5,4,p[2],20)).join(""),
ninjaband:g=>Rn(-10,g.F-10,140,20,10,g.c2),
segments:g=>[g.B-10,g.B-20].map(y=>L(`M-10 ${y}Q60 ${y+5} 130 ${y}`,3,dk(g.c,.72))).join(""),
clownbands:g=>both(s=>Rn(60+s*30-6,-30,12,200,0,"#fff")+L(`M${60+s*30-6} -10V140M${60+s*30+6} -10V140`,3,g.c3)),
whalebelly:g=>Ed(60,g.B,g.W-4,20,g.c2)+[48,60,72].map(x=>L(`M${x} ${g.B-12}V${g.B}`,2.5,dk(g.c2,.75))).join(""),
patches:g=>Rn(30,g.B-26,16,14,2,"#ff8a8a",1,-8)+Rn(76,g.T+10,14,12,2,"#7fb2ff",1,10)+L(`M31 ${g.B-26}l2 3M44 ${g.B-14}l-2 -3M77 ${g.T+10}l2 3`,2)
};
const FACE={
carrot:g=>P(`M58 ${g.F+5}L82 ${g.F+10}L58 ${g.F+13}Z`,"#ff8a1f")+L(`M64 ${g.F+7}l2 3M70 ${g.F+9}l2 2`,2),
beak:g=>P(`M53 ${g.F+6}Q60 ${g.F+2} 67 ${g.F+6}L60 ${g.F+17}Z`,"#ffb020"),
duckbill:g=>E(60,g.F+11,13,7,"#ffa62b")+L(`M49 ${g.F+11}H71`,2.5),
bigbeak:g=>P(`M50 ${g.F+6}Q60 ${g.F} 70 ${g.F+6}L60 ${g.F+26}Z`,"#ff7a1f")+L(`M53 ${g.F+12}H67`,3,"#ffe066"),
hookbeak:g=>P(`M52 ${g.F+4}Q60 ${g.F-2} 68 ${g.F+4}Q70 ${g.F+16} 60 ${g.F+22}Q62 ${g.F+12} 52 ${g.F+10}Z`,"#ffe9b0"),
toucan:g=>P(`M50 ${g.F+5}Q62 ${g.F-3} 94 ${g.F+6}Q102 ${g.F+12} 92 ${g.F+19}Q70 ${g.F+22} 50 ${g.F+13}Z`,"#ff9f1c")+Pn(`M86 ${g.F+5}Q99 ${g.F+8} 96 ${g.F+15}Q92 ${g.F+12} 86 ${g.F+5}Z`,INK)+L(`M52 ${g.F+9}Q70 ${g.F+10} 92 ${g.F+12}`,2.5),
flamingobeak:g=>P(`M53 ${g.F+5}Q61 ${g.F+1} 68 ${g.F+5}L66 ${g.F+14}Q62 ${g.F+22} 56 ${g.F+23}Q60 ${g.F+14} 53 ${g.F+5}Z`,"#fff3e6")+Pn(`M64 ${g.F+15}Q62 ${g.F+21} 57 ${g.F+22}Q60 ${g.F+17} 60 ${g.F+14}Z`,INK),
wattle:g=>P(`M57 ${g.F+17}Q56 ${g.F+27} 61 ${g.F+27}Q64 ${g.F+22} 62 ${g.F+17}Z`,"#ff4d4d"),
snout:g=>E(60,g.F+12,11,8,dk(g.c,.88))+Ed(56,g.F+12,2,3,"#8a3a5a")+Ed(64,g.F+12,2,3,"#8a3a5a"),
dognose:g=>P(`M54 ${g.F+7}Q60 ${g.F+4} 66 ${g.F+7}Q66 ${g.F+12} 60 ${g.F+13}Q54 ${g.F+12} 54 ${g.F+7}Z`,INK)+Ed(58,g.F+7,2.2,1.2,"#fff",0,.8),
catnose:g=>P(`M56.5 ${g.F+7}H63.5L60 ${g.F+11}Z`,"#ff7aa5",'stroke-width="2.5"'),
nostrils:g=>Ed(55.5,g.F+10,1.8,2.6,INK)+Ed(64.5,g.F+10,1.8,2.6,INK),
whiskers:g=>both(s=>L(`M${60+s*(g.ex+10)} ${g.F+10}L${60+s*(g.ex+22)} ${g.F+7}M${60+s*(g.ex+10)} ${g.F+14}L${60+s*(g.ex+22)} ${g.F+16}`,2.5)),
trunk:g=>P(`M52 ${g.F+5}Q51 ${g.F+24} 45 ${g.F+33}Q43 ${g.F+41} 52 ${g.F+40}Q58 ${g.F+32} 62 ${g.F+18}Q64 ${g.F+10} 68 ${g.F+5}Z`,g.c)+L(`M54 ${g.F+20}h6M52 ${g.F+27}h6`,2.5,dk(g.c,.6)),
tusks:g=>both(s=>P(`M${60+s*10} ${g.F+12}Q${60+s*15} ${g.F+30} ${60+s*7} ${g.F+35}Q${60+s*8} ${g.F+24} ${60+s*4} ${g.F+15}Z`,"#fff6e0")),
rhinohorn:g=>P(`M53 ${g.F+9}L59 ${g.F-12}Q61 ${g.F-14} 63 ${g.F-10}L67 ${g.F+9}Z`,"#f2ead6"),
rednose:g=>C(60,g.F+8,6,"#ff4d4d")+D(58,g.F+6,1.8,"#fff",.8),
freckles:g=>both(s=>[0,1,2].map(i=>D(60+s*(g.ex+5+i*3),g.F+9+(i%2)*2,1.1,"#c9734f")).join("")),
buttons:g=>C(60,g.F+27,3.5,"#ff4d6d",'stroke-width="2.5"')+C(60,g.F+35,3.5,"#4dc9f6",'stroke-width="2.5"'),
buck:g=>Rr(56,g.F+17,8,7,2,"#fff",0).replace('stroke-width="4"','stroke-width="2.5"')+L(`M60 ${g.F+18}V${g.F+23}`,1.5),
koalanose:g=>Ed(60,g.F+9,7,9,INK)+Ed(58,g.F+5,2,1.5,"#fff",0,.7),
molenose:g=>E(60,g.F+10,9,7,"#ff8fb3"),
hippo:g=>E(60,g.F+18,g.W-10,13,lt(g.c,.25))+Ed(52,g.F+15,2.2,3,INK)+Ed(68,g.F+15,2.2,3,INK),
cowmuzzle:g=>E(60,g.F+18,21,11,g.c2)+Ed(52,g.F+17,2.5,3.5,"#c25a72")+Ed(68,g.F+17,2.5,3.5,"#c25a72"),
trihorns:g=>both(s=>P(`M${60+s*g.ex-4} ${g.F-9}L${60+s*(g.ex+4)} ${g.F-30}L${60+s*g.ex+4} ${g.F-9}Z`,"#fff3d6"))+P(`M56 ${g.F+9}L60 ${g.F-1}L64 ${g.F+9}Z`,"#fff3d6"),
sabers:g=>both(s=>P(`M${60+s*3} ${g.F+16}L${60+s*6} ${g.F+30}L${60+s*9} ${g.F+15}Z`,"#ffffff",'stroke-width="3"')),
beardlong:g=>cloud([[48,g.F+18,9],[60,g.F+20,10],[72,g.F+18,9],[52,g.F+30,9],[68,g.F+30,9],[60,g.F+38,9]],"#f5f5f5"),
gnomebeard:g=>cloud([[46,g.F+16,9],[60,g.F+18,10],[74,g.F+16,9],[52,g.F+28,8],[68,g.F+28,8],[60,g.F+34,8]],"#ffffff"),
mustache:g=>P(`M60 ${g.F+11}Q52 ${g.F+7} 46 ${g.F+12}Q44 ${g.F+17} 50 ${g.F+17}Q55 ${g.F+15} 60 ${g.F+14}Q65 ${g.F+15} 70 ${g.F+17}Q76 ${g.F+17} 74 ${g.F+12}Q68 ${g.F+7} 60 ${g.F+11}Z`,"#5a3a22",'stroke-width="3"'),
skullnose:g=>Pn(`M60 ${g.F+12}L56.5 ${g.F+6}Q60 ${g.F+4} 63.5 ${g.F+6}Z`,INK)
};
const eyeDot=(x,y)=>Ed(x,y,5.5,7,INK)+D(x+1.6,y-2.8,2.3,"#fff")+D(x-1.8,y+3,1.1,"#fff");
const ARC=(x,y,c)=>L(`M${x-6} ${y+2}Q${x} ${y-7} ${x+6} ${y+2}`,4,c);
const EYES={
dot:g=>both(s=>eyeDot(60+s*g.ex,g.F)),
big:g=>both(s=>{const x=60+s*g.ex;return C(x,g.F,8.5,"#fff")+D(x+s*.6,g.F+1,4.6,INK)+D(x+s*.6+1.6,g.F-1.4,1.7,"#fff")}),
happy:g=>both(s=>ARC(60+s*g.ex,g.F,g.ink)),
sleepy:g=>both(s=>{const x=60+s*g.ex;return Ed(x,g.F+1,5.5,6.5,INK)+Pn(`M${x-8} ${g.F+1}H${x+8}V${g.F-10}H${x-8}Z`,g.under)+L(`M${x-7} ${g.F+1}H${x+7}`,3.5)}),
angry:g=>both(s=>{const x=60+s*g.ex;return eyeDot(x,g.F+1)+L(`M${x+s*7} ${g.F-11}L${x-s*5} ${g.F-7}`,3.5,g.ink)}),
sparkle:g=>both(s=>{const x=60+s*g.ex;return Ed(x,g.F,6.5,8.2,INK)+D(x+2,g.F-3,2.8,"#fff")+D(x-2.2,g.F+3.2,1.5,"#fff")}),
cyclops:g=>C(60,g.F,12,"#fff")+D(60,g.F+1,7,INK)+D(63,g.F-3,2.6,"#fff")+D(57,g.F+4,1.3,"#fff"),
screen:g=>both(s=>{const x=60+s*g.ex;return Ed(x,g.F-1,7,9,"#5ff2ff",0,.3)+Rn(x-3.5,g.F-7,7,12,3.5,"#5ff2ff")}),
alien:g=>both(s=>{const x=60+s*(g.ex+1);return Ed(x,g.F,7.5,10.5,INK,s*-20)+Ed(x-s*1.5,g.F-4,2.5,3,"#fff",s*-20)}),
jack:g=>both(s=>{const x=60+s*g.ex;return P(`M${x-7} ${g.F+5}L${x} ${g.F-7}L${x+7} ${g.F+5}Z`,"#ffe066")}),
hollow:g=>both(s=>Ed(60+s*g.ex,g.F,7.5,8.5,INK)),
zombie:g=>C(60-g.ex,g.F,8.5,"#fff")+D(60-g.ex+1,g.F+1,2.5,INK)+eyeDot(60+g.ex,g.F+1),
cateyes:g=>both(s=>{const x=60+s*g.ex;return E(x,g.F,6.5,8,"#ffd23d")+Ed(x,g.F,1.8,6,INK)}),
spider:g=>both(s=>C(60+s*9,g.F+1,6.5,"#fff")+D(60+s*9,g.F+2,3,INK)+C(60+s*20,g.F-7,3.5,"#fff",'stroke-width="2.5"')),
glow:g=>both(s=>{const x=60+s*g.ex;return Ed(x,g.F,9,7,"#5ff2ff",0,.35)+Ed(x,g.F,4.5,3.2,"#bffaff")}),
pixel:g=>both(s=>{const x=60+s*g.ex;return Rn(x-5,g.F-6,10,12,1.5,INK)+Rn(x-3,g.F-4,3,3,0,"#fff")}),
cyborg:g=>eyeDot(60-g.ex,g.F)+C(60+g.ex,g.F,7.5,"#3a3f52")+D(60+g.ex,g.F,6,"#ff3b4d",.3)+D(60+g.ex,g.F,3.2,"#ff3b4d"),
none:g=>""
};
const MOUTH={
smile:g=>L(`M53 ${g.y}Q60 ${g.y+7} 67 ${g.y}`,4,g.ink),
grin:g=>P(`M51 ${g.y-1}H69Q68 ${g.y+10} 60 ${g.y+10}Q52 ${g.y+10} 51 ${g.y-1}Z`,"#7a1f3d")+Pn(`M54.5 ${g.y+6}Q60 ${g.y+2.5} 65.5 ${g.y+6}Q60 ${g.y+9.5} 54.5 ${g.y+6}Z`,"#ff7a9c"),
o:g=>E(60,g.y+3,3.5,4.5,"#7a1f3d",0,'stroke-width="3"'),
flat:g=>L(`M55 ${g.y+2}H65`,4,g.ink),
cat:g=>L(`M52 ${g.y}Q56 ${g.y+5} 60 ${g.y}Q64 ${g.y+5} 68 ${g.y}`,3.5,g.ink),
fang:g=>L(`M52 ${g.y}Q60 ${g.y+7} 68 ${g.y}`,4,g.ink)+both(s=>P(`M${60+s*3} ${g.y+3.5}L${60+s*5} ${g.y+9}L${60+s*7} ${g.y+3}Z`,"#fff",'stroke-width="2"')),
tongue:g=>P(`M58 ${g.y+3}Q58 ${g.y+11} 62 ${g.y+11}Q66 ${g.y+11} 65.5 ${g.y+2}Z`,"#ff7a9c",'stroke-width="3"')+L(`M52 ${g.y}Q60 ${g.y+7} 68 ${g.y}`,4,g.ink),
smirk:g=>L(`M53 ${g.y+2}Q61 ${g.y+5} 67 ${g.y-2}`,4,g.ink),
teeth:g=>P(`M50 ${g.y-1}H70Q69 ${g.y+10} 60 ${g.y+10}Q51 ${g.y+10} 50 ${g.y-1}Z`,"#7a1f3d")+Pn(`M51.5 ${g.y+.5}H68.5V${g.y+3.5}H51.5Z`,"#fff"),
sharkteeth:g=>P(`M47 ${g.y-2}H73Q71 ${g.y+11} 60 ${g.y+11}Q49 ${g.y+11} 47 ${g.y-2}Z`,"#7a1f3d")+Pn(`M49 ${g.y}L52.5 ${g.y+5}L56 ${g.y}L59.5 ${g.y+5}L63 ${g.y}L66.5 ${g.y+5}L71 ${g.y}Z`,"#fff"),
wide:g=>L(`M42 ${g.y-3}Q60 ${g.y+11} 78 ${g.y-3}`,4,g.ink),
zigzag:g=>L(`M50 ${g.y+2}L54 ${g.y-1}L58 ${g.y+3}L62 ${g.y-1}L66 ${g.y+3}L70 ${g.y}`,3.5,g.ink),
teethline:g=>L(`M50 ${g.y+2}H70`,3)+L(`M54 ${g.y-1}V${g.y+5}M58 ${g.y-1}V${g.y+5}M62 ${g.y-1}V${g.y+5}M66 ${g.y-1}V${g.y+5}`,2.5),
screenmouth:g=>L(`M54 ${g.y}Q60 ${g.y+5} 66 ${g.y}`,3,"#5ff2ff"),
pixelmouth:g=>Rn(52,g.y,4,4,0,INK)+Rn(56,g.y+3,8,4,0,INK)+Rn(64,g.y,4,4,0,INK),
jack:g=>P(`M47 ${g.y-2}L51 ${g.y+4}L55 ${g.y}L60 ${g.y+6}L65 ${g.y}L69 ${g.y+4}L73 ${g.y-2}Q60 ${g.y+16} 47 ${g.y-2}Z`,"#ffe066"),
none:g=>""
};
const ACC={
tophat:{f:g=>Rr(45,g.T-28,30,27,4,"#26263d")+Rn(47,g.T-10,26,6,0,"#ff4d4d")+Rr(36,g.T-5,48,9,4.5,"#26263d")},
scarf:{f:g=>P(`M${60-g.W+3} ${g.F+20}Q60 ${g.F+30} ${60+g.W-3} ${g.F+20}L${60+g.W-1} ${g.F+30}Q60 ${g.F+40} ${60-g.W+1} ${g.F+30}Z`,g.ac||"#ff4d6d")+Rr(60+g.W-20,g.F+28,11,20,3,g.ac||"#ff4d6d",-8)+L(`M${60+g.W-17} ${g.F+44}h6`,2.5,"#fff")},
elfhat:{f:g=>P(`M${60-g.W+5} ${g.T+10}Q50 ${g.T-28} ${60+22} ${g.T-34}Q${60+16} ${g.T-16} ${60+g.W-5} ${g.T+10}Z`,"#2fa84f")+Rr(60-g.W+3,g.T+3,2*(g.W-3),10,5,"#fff")+C(82,g.T-34,5,"#ffd23d")},
santa:{f:g=>P(`M${60-g.W+5} ${g.T+10}Q50 ${g.T-26} ${60+20} ${g.T-28}Q${60+30} ${g.T-20} ${60+28} ${g.T-4}L${60+g.W-5} ${g.T+10}Z`,"#ff3b3b")+Rr(60-g.W+3,g.T+3,2*(g.W-3),10,5,"#fff")+C(88,g.T-4,6,"#fff")},
beanie:{f:g=>{const c=g.ac||"#4d8bff";return C(60,g.T-17,7,"#fff")+P(`M${60-g.W+7} ${g.T+14}Q${60-g.W+7} ${g.T-14} 60 ${g.T-14}Q${60+g.W-7} ${g.T-14} ${60+g.W-7} ${g.T+14}Z`,c)+Rr(60-g.W+5,g.T+5,2*(g.W-5),11,5,dk(c,.8))}},
earmuffs:{f:g=>L(`M${60-g.W+2} ${g.F-8}Q60 ${g.T-26} ${60+g.W-2} ${g.F-8}`,10)+L(`M${60-g.W+2} ${g.F-8}Q60 ${g.T-26} ${60+g.W-2} ${g.F-8}`,5,"#ff8fc3")+both(s=>C(60+s*g.W,g.F-6,10,"#ffd1e6"))},
tiara:{f:g=>P(`M46 ${g.T+6}L48 ${g.T-6}L54 ${g.T}L60 ${g.T-12}L66 ${g.T}L72 ${g.T-6}L74 ${g.T+6}Z`,"#e8ecf2",'stroke-width="3"')+C(60,g.T-1,3,"#ff4dd2",'stroke-width="2"')},
crown:{f:g=>P(`M42 ${g.T+6}L38 ${g.T-16}L50 ${g.T-6}L60 ${g.T-22}L70 ${g.T-6}L82 ${g.T-16}L78 ${g.T+6}Z`,"#ffd23d")+D(60,g.T-3,3.5,"#ff4d6d")+D(48,g.T,2.5,"#4dc9f6")+D(72,g.T,2.5,"#4dc9f6")+D(53,g.T-14,0,"#fff")},
bow:{f:g=>{const x=60+g.W*.5,y=g.T+6,c=g.ac||"#ff6fb5";return P(`M${x} ${y}L${x-14} ${y-10}Q${x-17} ${y} ${x-14} ${y+10}Z`,c)+P(`M${x} ${y}L${x+14} ${y-10}Q${x+17} ${y} ${x+14} ${y+10}Z`,c)+C(x,y,4.5,lt(c,.3))}},
strawhat:{f:g=>E(60,g.T+3,g.W+14,8,"#f2d38a")+P(`M40 ${g.T+3}Q40 ${g.T-20} 60 ${g.T-20}Q80 ${g.T-20} 80 ${g.T+3}Z`,"#f2d38a")+Rn(42,g.T-5,36,6,0,"#ff4d4d")+L(`M30 ${g.T+5}l-4 6M90 ${g.T+5}l4 6`,2.5,"#c9a44a")},
mushcap:{f:g=>P(`M${60-g.W-10} ${g.T+22}Q${60-g.W-8} ${g.T-20} 60 ${g.T-22}Q${60+g.W+8} ${g.T-20} ${60+g.W+10} ${g.T+22}Q60 ${g.T+12} ${60-g.W-10} ${g.T+22}Z`,"#ff4d4d")+[[40,g.T+2,6],[62,g.T-10,5],[82,g.T+4,6],[52,g.T+12,3.5],[74,g.T+12,3]].map(p=>D(p[0],p[1],p[2],"#fff")).join("")},
hardhat:{f:g=>P(`M${60-g.W+6} ${g.T+10}Q${60-g.W+8} ${g.T-16} 60 ${g.T-16}Q${60+g.W-8} ${g.T-16} ${60+g.W-6} ${g.T+10}Z`,"#ffd23d")+Rr(60-g.W,g.T+5,2*g.W,8,4,"#ffd23d")+L(`M60 ${g.T-14}V${g.T+4}`,3,"#e0a800")+(g.lamp?C(60,g.T-4,5,"#fff3a0"):"")},
flowercrown:{f:g=>[[38,g.T+8,"#ff8fc3"],[50,g.T,"#ffe066"],[60,g.T-3,"#c79bff"],[70,g.T,"#ff8fc3"],[82,g.T+8,"#7fd8ff"]].map(p=>[0,72,144,216,288].map(a=>{const r=a*Math.PI/180;return D(p[0]+Math.cos(r)*4,p[1]+Math.sin(r)*4,3.6,p[2])}).join("")+D(p[0],p[1],2.4,"#ffd23d")).join("")},
cap:{f:g=>{const c=g.ac||"#ff4d4d";return P(`M${60-g.W+6} ${g.T+12}Q${60-g.W+8} ${g.T-14} 60 ${g.T-14}Q${60+g.W-8} ${g.T-14} ${60+g.W-6} ${g.T+12}Z`,c)+P(`M${60+g.W-16} ${g.T+6}Q${60+g.W+18} ${g.T+3} ${60+g.W+20} ${g.T+13}Q${60+g.W} ${g.T+16} ${60+g.W-16} ${g.T+13}Z`,dk(c,.8))+C(60,g.T-14,3,dk(c,.8),'stroke-width="2.5"')}},
witch:{f:g=>P(`M42 ${g.T+6}L64 ${g.T-38}Q71 ${g.T-36} 70 ${g.T-30}L78 ${g.T+6}Z`,"#2b2b3d")+Rn(45,g.T-6,31,6,0,"#9b5cff")+E(60,g.T+6,g.W+12,6,"#2b2b3d")},
wizard:{f:g=>P(`M40 ${g.T+6}L60 ${g.T-40}L80 ${g.T+6}Z`,"#5b3fd1")+star4(58,g.T-14,4,"#ffe566")+star4(68,g.T-2,3,"#ffe566")+D(52,g.T-2,1.8,"#ffe566")+E(60,g.T+6,g.W+10,6,"#5b3fd1")},
knight:{f:g=>cloud([[60,g.T-20,6],[66,g.T-26,6],[72,g.T-30,5]],"#ff4d4d")+P(`M${60-g.W-2} ${g.F-6}Q${60-g.W} ${g.T-12} 60 ${g.T-12}Q${60+g.W} ${g.T-12} ${60+g.W+2} ${g.F-6}Q60 ${g.F-14} ${60-g.W-2} ${g.F-6}Z`,"#c9d2e0")+L(`M60 ${g.T-10}V${g.F-12}`,3,"#9aa5b8")+[[40,g.T+6],[80,g.T+6]].map(p=>D(p[0],p[1],2.4,"#8a95a8")).join("")},
jester:{f:g=>P(`M${60-g.W+4} ${g.T+12}Q${60-g.W-6} ${g.T-18} ${60-g.W-14} ${g.T-6}Q46 ${g.T-14} 60 ${g.T-4}Z`,"#ff4d6d")+P(`M${60+g.W-4} ${g.T+12}Q${60+g.W+6} ${g.T-18} ${60+g.W+14} ${g.T-6}Q74 ${g.T-14} 60 ${g.T-4}Z`,"#7c4dff")+P(`M${60-g.W+3} ${g.T+12}Q60 ${g.T-6} ${60+g.W-3} ${g.T+12}Q60 ${g.T+6} ${60-g.W+3} ${g.T+12}Z`,"#ffd23d")+C(60-g.W-14,g.T-6,4.5,"#ffd23d")+C(60+g.W+14,g.T-6,4.5,"#ffd23d")},
turban:{f:g=>cloud([[46,g.T+2,11],[60,g.T-4,13],[74,g.T+2,11]],"#ffe066")+L(`M40 ${g.T}Q60 ${g.T-10} 80 ${g.T}`,2.5,"#e0b312")+C(60,g.T+2,4,"#ff4d6d")+L(`M60 ${g.T-2}Q66 ${g.T-22} 72 ${g.T-20}`,3,"#4dc9f6")},
gnomehat:{f:g=>P(`M${60-g.W+3} ${g.T+14}Q52 ${g.T-34} 62 ${g.T-42}Q72 ${g.T-18} ${60+g.W-3} ${g.T+14}Q60 ${g.T+6} ${60-g.W+3} ${g.T+14}Z`,"#ff4d4d")},
headphones:{f:g=>L(`M${60-g.W+2} ${g.F-4}Q${60-g.W} ${g.T-14} 60 ${g.T-14}Q${60+g.W} ${g.T-14} ${60+g.W-2} ${g.F-4}`,10)+L(`M${60-g.W+2} ${g.F-4}Q${60-g.W} ${g.T-14} 60 ${g.T-14}Q${60+g.W} ${g.T-14} ${60+g.W-2} ${g.F-4}`,5,"#4d4d6e")+both(s=>Rr(60+s*g.W-7,g.F-14,14,22,7,g.ac||"#ff4d8d"))},
headset:{f:g=>ACC.headphones.f(g)+L(`M${60-g.W+2} ${g.F+4}Q${60-g.W+8} ${g.F+20} 48 ${g.F+18}`,3.5)+C(47,g.F+18,3.5,"#4d4d6e",'stroke-width="2.5"')},
headband:{f:g=>Rr(60-g.W+2,g.F-21,2*g.W-4,9,4.5,"#ff3b4d")+P(`M${60+g.W-4} ${g.F-18}L${60+g.W+16} ${g.F-24}L${60+g.W+12} ${g.F-14}Z`,"#ff3b4d",'stroke-width="3"')+P(`M${60+g.W-4} ${g.F-16}L${60+g.W+14} ${g.F-8}L${60+g.W+6} ${g.F-4}Z`,"#ff3b4d",'stroke-width="3"')},
pirate:{f:g=>P(`M${60-g.W-8} ${g.T+10}Q60 ${g.T-34} ${60+g.W+8} ${g.T+10}Q60 ${g.T+2} ${60-g.W-8} ${g.T+10}Z`,"#26263d")+C(60,g.T-6,5,"#fff",'stroke-width="0"')+L(`M55 ${g.T+1}L65 ${g.T-1}M55 ${g.T-1}L65 ${g.T+1}`,2,"#fff")+D(58,g.T-7,1.2,INK)+D(62,g.T-7,1.2,INK)},
eyepatch:{f:g=>L(`M${60-g.W+2} ${g.F-14}L${60+g.W-2} ${g.F+2}`,3)+E(60+g.ex,g.F,8,8.5,INK)},
chef:{f:g=>cloud([[47,g.T-14,10],[60,g.T-20,12],[73,g.T-14,10]],"#fff")+Rr(44,g.T-12,32,16,4,"#fff")},
cowboy:{f:g=>P(`M${60-g.W-12} ${g.T+4}Q${60-g.W-8} ${g.T+12} 60 ${g.T+10}Q${60+g.W+8} ${g.T+12} ${60+g.W+12} ${g.T+4}Q${60+g.W} ${g.T+2} 60 ${g.T+2}Q${60-g.W} ${g.T+2} ${60-g.W-12} ${g.T+4}Z`,"#a8744f")+P(`M42 ${g.T+4}Q40 ${g.T-20} 52 ${g.T-18}L60 ${g.T-12}L68 ${g.T-18}Q80 ${g.T-20} 78 ${g.T+4}Z`,"#a8744f")+Rn(43,g.T-4,34,5,0,"#5a3a22")},
bandananeck:{f:g=>P(`M${60-g.W+8} ${g.F+22}L${60+g.W-8} ${g.F+22}L60 ${g.F+38}Z`,"#ff4d4d")+D(54,g.F+26,1.5,"#fff")+D(64,g.F+27,1.5,"#fff")+D(60,g.F+32,1.5,"#fff")},
shades:{f:g=>P(`M${60-g.ex-10} ${g.F-7}H${60+g.ex+10}V${g.F+1}Q${60+g.ex+10} ${g.F+10} ${60+g.ex} ${g.F+10}Q${60+3} ${g.F+10} 62 ${g.F+1}H58Q${60-3} ${g.F+10} ${60-g.ex} ${g.F+10}Q${60-g.ex-10} ${g.F+10} ${60-g.ex-10} ${g.F+1}Z`,INK)+L(`M${60-g.ex-6} ${g.F-3}h5`,2.5,"#fff",.8)},
monocle:{f:g=>`<circle cx="${60+g.ex}" cy="${g.F}" r="9.5" fill="#bfeaff" fill-opacity=".25" stroke="#e0a800" stroke-width="3.5"/>`+L(`M${60+g.ex+7} ${g.F+6}Q${60+g.ex+10} ${g.F+22} ${60+g.ex+2} ${g.F+28}`,2,"#e0a800")},
fedora:{f:g=>E(60,g.T+4,g.W+10,7,"#6b4a2e")+P(`M42 ${g.T+4}Q42 ${g.T-18} 60 ${g.T-14}Q78 ${g.T-18} 78 ${g.T+4}Z`,"#6b4a2e")+Rn(43,g.T-4,34,5,0,"#2b2b3d")},
firehelmet:{f:g=>E(60,g.T+6,g.W+8,7,"#ff3b30")+P(`M${60-g.W+6} ${g.T+6}Q${60-g.W+8} ${g.T-18} 60 ${g.T-18}Q${60+g.W-8} ${g.T-18} ${60+g.W-6} ${g.T+6}Z`,"#ff3b30")+P(`M52 ${g.T-14}H68V${g.T}Q60 ${g.T+5} 52 ${g.T}Z`,"#ffd23d",'stroke-width="3"')},
beret:{f:g=>E(54,g.T+2,g.W-2,10,"#ff4d6d",-8)+Rr(52,g.T-12,4,6,2,"#ff4d6d").replace('stroke-width="4"','stroke-width="2.5"')},
aviator:{f:g=>P(`M${60-g.W+4} ${g.F-6}Q${60-g.W+6} ${g.T-14} 60 ${g.T-14}Q${60+g.W-6} ${g.T-14} ${60+g.W-4} ${g.F-6}Q60 ${g.T+8} ${60-g.W+4} ${g.F-6}Z`,"#8a5a3c")+both(s=>C(60+s*11,g.T+6,8,"#bfeaff",'fill-opacity=".85"'))+L(`M52 ${g.T+6}h16`,3)},
pith:{f:g=>E(60,g.T+6,g.W+10,7,"#e8d7a8")+P(`M${60-g.W+8} ${g.T+6}Q${60-g.W+8} ${g.T-20} 60 ${g.T-20}Q${60+g.W-8} ${g.T-20} ${60+g.W-8} ${g.T+6}Z`,"#e8d7a8")+Rn(60-g.W+10,g.T-2,2*g.W-20,5,0,"#6b4a2e")},
earpiece:{f:g=>L(`M${60-g.W+2} ${g.F-2}Q${60-g.W-8} ${g.F+12} ${60-g.W+4} ${g.F+26}`,2.5,"#cfd6e4")+C(60-g.W+1,g.F-2,3.5,"#cfd6e4",'stroke-width="2.5"')},
snorkel:{f:g=>`<rect x="${60-g.ex-11}" y="${g.F-11}" width="${2*g.ex+22}" height="22" rx="10" fill="#bfeaff" fill-opacity=".45" ${SW}/>`+L(`M${60-g.W+2} ${g.F}H${60-g.ex-11}M${60+g.ex+11} ${g.F}H${60+g.W-2}`,4)+OL(`M${60+g.W-4} ${g.F+12}V${g.T-14}`,"#ff9f1c",6)},
helmet:{f:g=>{const cy=(g.T+g.B)/2,r=Math.max(g.B-g.T,2*g.W)/2+9;return`<circle cx="60" cy="${cy}" r="${r}" fill="#bfeaff" fill-opacity=".22" ${SW}/>`+L(`M${60-r*.62} ${cy-r*.45}Q${60-r*.4} ${cy-r*.8} ${60-r*.05} ${cy-r*.88}`,4,"#fff",.9)}},
saucer:{f:g=>E(60,g.F+26,g.W+22,9,"#c9d2e0")+[-26,-9,9,26].map((x,i)=>D(60+x,g.F+27,2.6,i%2?"#ff7acb":"#ffe066")).join("")},
ring:{b:g=>`<g transform="rotate(-14 60 ${g.F+6})">${L(`M${60-g.W-22} ${g.F+6}A${g.W+22} 10 0 0 1 ${60+g.W+22} ${g.F+6}`,11)+L(`M${60-g.W-22} ${g.F+6}A${g.W+22} 10 0 0 1 ${60+g.W+22} ${g.F+6}`,5,"#ffe9b8")}</g>`,f:g=>`<g transform="rotate(-14 60 ${g.F+6})">${L(`M${60-g.W-22} ${g.F+6}A${g.W+22} 10 0 0 0 ${60+g.W+22} ${g.F+6}`,11)+L(`M${60-g.W-22} ${g.F+6}A${g.W+22} 10 0 0 0 ${60+g.W+22} ${g.F+6}`,5,"#ffe9b8")}</g>`},
fire:{f:g=>P(`M60 ${g.T+8}C42 ${g.T+4} 46 ${g.T-14} 54 ${g.T-26}C56 ${g.T-16} 64 ${g.T-18} 62 ${g.T-32}C80 ${g.T-18} 82 ${g.T+4} 60 ${g.T+8}Z`,"#ff7a1f")+Pn(`M60 ${g.T+6}C52 ${g.T+4} 55 ${g.T-6} 60 ${g.T-14}C67 ${g.T-6} 68 ${g.T+3} 60 ${g.T+6}Z`,"#ffe066")},
cherry:{f:g=>L(`M60 ${g.T-6}Q62 ${g.T-18} 70 ${g.T-20}`,3,"#4f9a45")+C(60,g.T-5,7,"#ff2f4d")+D(57.5,g.T-7.5,2,"#fff",.8)},
butter:{f:g=>Rr(51,g.T-7,18,10,2,"#fff0a0",-6)+Rn(54,g.T-5,6,2.5,1,"#fff",.9,-6)},
popcorn:{f:g=>cloud([[40,g.T+4,9],[50,g.T-4,10],[62,g.T-7,10],[74,g.T-3,10],[82,g.T+5,8],[56,g.T+4,8]],"#fff6d6")+[[50,g.T-4],[74,g.T-3]].map(p=>D(p[0],p[1],2.5,"#ffd23d")).join("")},
straw:{b:g=>Rr(64,g.T-30,9,40,3,"#ff8fc3",12)},
candle:{f:g=>Rr(56,g.T-22,8,24,3,"#7fd8ff")+L(`M56 ${g.T-14}l8 -4M56 ${g.T-6}l8 -4`,2.5,"#fff")+P(`M60 ${g.T-24}Q54 ${g.T-30} 60 ${g.T-38}Q66 ${g.T-30} 60 ${g.T-24}Z`,"#ffb020",'stroke-width="3"')},
visor:{f:g=>`<rect x="${60-g.W+2}" y="${g.F-10}" width="${2*(g.W-2)}" height="20" rx="10" fill="#5ff2ff" fill-opacity=".55" ${SW}/>`+L(`M${60-g.W+10} ${g.F-4}h10`,3,"#fff")},
laservisor:{f:g=>Rr(60-g.W+4,g.F-7,2*(g.W-4),14,7,"#ff2f4d")+L(`M${60-g.W+10} ${g.F}H${60+g.W-10}`,3,"#ffd0d6")},
collar:{b:g=>both(s=>P(`M60 ${g.F+22}L${60+s*(g.W+14)} ${g.F-8}L${60+s*(g.W+4)} ${g.F+28}Z`,"#c4203a"))},
turtleshell:{f:g=>P(`M${60-g.W-4} ${g.F-10}Q${60-g.W-2} ${g.T-16} 60 ${g.T-16}Q${60+g.W+2} ${g.T-16} ${60+g.W+4} ${g.F-10}Q60 ${g.F-18} ${60-g.W-4} ${g.F-10}Z`,"#4f9a45")+P(`M50 ${g.T-6}H70L74 ${g.T+6}L60 ${g.T+12}L46 ${g.T+6}Z`,"#7bcf6a",'stroke-width="2.5"')+L(`M46 ${g.T+6}L30 ${g.T+12}M74 ${g.T+6}L90 ${g.T+12}M50 ${g.T-6}L44 ${g.T-12}M70 ${g.T-6}L76 ${g.T-12}`,2.5)},
eggshell:{f:g=>P(`M${60-g.W-4} ${g.F+18}L${60-g.W+8} ${g.F+12}L${60-g.W+16} ${g.F+20}L52 ${g.F+12}L60 ${g.F+20}L68 ${g.F+12}L${60+g.W-16} ${g.F+20}L${60+g.W-8} ${g.F+12}L${60+g.W+4} ${g.F+18}Q${60+g.W+4} ${g.B+6} 60 ${g.B+6}Q${60-g.W-4} ${g.B+6} ${60-g.W-4} ${g.F+18}Z`,"#fff6e0")+P(`M44 ${g.T+8}L48 ${g.T-2}L54 ${g.T+4}L60 ${g.T-6}L66 ${g.T+4}L72 ${g.T-2}L76 ${g.T+8}Q60 ${g.T-14} 44 ${g.T+8}Z`,"#fff6e0")+D(46,g.B-6,3,"#9be07a")+D(74,g.B-10,3.5,"#9be07a")},
cape:{b:g=>P(`M${60-g.W+4} ${g.F}Q${60-g.W-18} ${g.B+4} ${60-g.W-8} ${g.B+8}H${60+g.W+8}Q${60+g.W+18} ${g.B+4} ${60+g.W-4} ${g.F}Z`,"#ff3b4d")},
hood:{f:g=>`<path fill-rule="evenodd" d="M${60-g.W-6} ${g.B}V${g.F-6}C${60-g.W-6} ${g.T-20} ${60+g.W+6} ${g.T-20} ${60+g.W+6} ${g.F-6}V${g.B}Z M60 ${g.F-22}C78 ${g.F-22} 84 ${g.F-6} 84 ${g.F+6}C84 ${g.F+22} 72 ${g.F+28} 60 ${g.F+28}C48 ${g.F+28} 36 ${g.F+22} 36 ${g.F+6}C36 ${g.F-6} 42 ${g.F-22} 60 ${g.F-22}Z" fill="#26213a" ${SW}/>`}
};
const PACKS=[
["Frostbite Peaks","#cfeeff",[
["Snowman","round","#ffffff","#e6f0ff","","","","carrot","dot","smile","tophat+scarf","U"],
["Penguin","sq","#2f3b6b","#ffffff","","flippers","face+belly","beak","dot","none","","C"],
["Polar Bear","round","#f7fbff","#e3ebf5","","bear","muzzle","dognose","dot","smile","","C"],
["Arctic Fox","sq","#e9f1fb","#ffffff","","fox","foxface","catnose","happy","cat","","U"],
["Snowy Owl","egg","#ffffff","#e3ecf7","#9fb3c8","tuft","speckle","beak","big","none","","R"],
["Reindeer","sq","#b5743f","#f0d2a8","#6b4426","antlers+deer","muzzle","rednose","dot","smile","","R"],
["Elf","tall","#ffd2b0","#ffb89a","","pointy","","freckles","happy","grin","elfhat","C"],
["Gingerbread","sq","#c98b4f","#ffffff","","","icing","buttons","dot","smile","","C"],
["Walrus","wide","#a8744f","#d9a57b","","","muzzle","tusks+whiskers","dot","none","","U"],
["Seal","blob","#a9b8c9","#d7e1ec","","flippers","belly","dognose+whiskers","sparkle","smile","","C"],
["Yeti","tall","#dff3ff","#8fc3ff","","horns+fur","face","","dot","fang","","L"],
["Husky","sq","#8e9bb0","#ffffff","","fox","huskymask","dognose","dot","tongue","","U"],
["Puffin","egg","#2b2b3d","#ffffff","","flippers","face","bigbeak","dot","none","","R"],
["Moose","wide","#7a4f2f","#a8774f","","moose","muzzle","nostrils","dot","smile","","U"],
["Ice Cube","sq","#bfeaff","#ffffff","","","shine","","sleepy","o","","C"],
["Snow Bunny","egg","#ffffff","#ffd1e0","","bunny","","catnose","sparkle","cat","scarf","C","#7fb2ff"],
["Cocoa Bear","round","#8a5a3c","#c99a74","","bear","muzzle","dognose","happy","smile","beanie","E","#ff4d6d"],
["Aurora Spirit","ghost","#b49bff","#7fe7e0","","","aurora","","sparkle","smile","tiara","M"]]],
["Sunny Farm","#fff0b8",[
["Cow","sq","#ffffff","#ffb3c1","#2b2b3d","cow","cowspots","cowmuzzle","dot","none","","C"],
["Pig","round","#ffb3c6","#ff8fab","","pig","","snout","dot","smile","","C"],
["Chick","egg","#ffe066","#ffb703","","chicktuft","","beak","sparkle","none","","C"],
["Hen","egg","#ffffff","#ffd1d1","","comb","","beak+wattle","dot","none","","U"],
["Sheep","round","#4a4458","#6a6478","","sheepears+wool","","","big","smile","","U"],
["Goat","tall","#efe6d8","#ffffff","","goat","","nostrils","sleepy","smirk","","U"],
["Horse","tall","#a0673d","#e8c39e","#5a3a22","horse+mane2","muzzle","nostrils","dot","smile","","U"],
["Duck","round","#fff6d6","","","chicktuft","","duckbill","dot","none","","C"],
["Barn Cat","sq","#ff9f43","#fff1dd","#d9731e","cat","tabby+muzzle","catnose+whiskers","happy","cat","","C"],
["Farm Dog","sq","#d9a066","#fff1dd","#8a5a3c","dog","muzzle+eyespot","dognose","dot","tongue","","C"],
["Bunny","egg","#c9a27a","#fff4e6","","bunny","belly","catnose+buck","dot","cat","","C"],
["Mouse","round","#b8b8c8","#ffc2d1","","mouse","","catnose+whiskers","sparkle","smile","","C"],
["Turkey","round","#8b5a3c","","","tailfan","","beak+wattle","big","none","","R"],
["Donkey","tall","#9a9aaa","#e9e9f0","","donkey","muzzle","nostrils","sleepy","smile","","U"],
["Goose","egg","#ffffff","","","","","duckbill","dot","none","bow","U","#7fb2ff"],
["Llama","tall","#f3e3c8","#ffffff","","llama+wool","","nostrils","sleepy","smirk","","R"],
["Scarecrow","sq","#f2d38a","#c98b4f","","","patches","","dot","zigzag","strawhat","L"],
["Golden Goose","egg","#ffd43b","#ffe98a","","","shine","duckbill","sparkle","none","crown","M"]]],
["Whispering Woods","#d2f2c2",[
["Fox","sq","#ff7b2e","#ffffff","","fox","foxface","catnose","dot","cat","","C"],
["Raccoon","sq","#8e95a8","#ffffff","#3a3f52","cat","mask+muzzle","dognose","big","smirk","","C"],
["Owl","egg","#9b6b4a","#f2dcc0","","tuft","owlface","beak","big","none","","R"],
["Brown Bear","round","#9a6a45","#d9b48f","","bear","muzzle","dognose","dot","smile","","C"],
["Squirrel","sq","#d97a3a","#ffe2c4","","cat+tail","belly","catnose+buck","sparkle","cat","","C"],
["Hedgehog","round","#f2d0a8","","","quills","","dognose","dot","smile","","U"],
["Fawn","sq","#c98b55","#fff4e0","","deer","fawnspots+muzzle","dognose","sparkle","smile","","U"],
["Golden Stag","sq","#f6ecd6","#ffffff","#ffcf3f","antlers+deer","muzzle","dognose","sparkle","smile","","L"],
["Skunk","sq","#3a3550","#ffffff","","cat+skunktail","stripe","catnose","big","smile","","R"],
["Beaver","sq","#8a5a3c","#c99a74","","bear+beavertail","muzzle","dognose+buck","dot","none","","C"],
["Wolf","tall","#7f8aa3","#dfe5ef","","fox","foxface","dognose","angry","fang","","E"],
["Frog","wide","#6fd65f","#c8f5a8","","frogeyes","belly","","none","wide","","C"],
["Mushroom","sq","#fff2df","","","","","","dot","smile","mushcap","U"],
["Chipmunk","round","#c98b55","#ffe2c4","#6b4026","bear","chipstripes+muzzle","catnose","sparkle","cat","","C"],
["Bluebird","egg","#4da3ff","#ffe0c2","","chicktuft","belly","beak","dot","none","","C"],
["Snail","blob","#b5e8a6","","","shell+antenna","","","dot","smile","","U"],
["Miner Mole","round","#5c4a5e","#9a86a0","","","face","molenose","sleepy","none","hardhat","R"],
["Forest Spirit","ghost","#8ff0c8","","","","","","sparkle","smile","flowercrown","M"]]],
["Coral Reef","#b8ecff",[
["Octopus","round","#ff6fa8","#ffc2dc","","tentacles","","","dot","smile","","C"],
["Crab","wide","#ff5c4d","#ffd0c2","","claws","","","big","smile","","C"],
["Pufferfish","round","#ffd93d","#fff3c2","","puffspikes+fins","belly","","sparkle","o","","U"],
["Jellyfish","round","#c79bff","","","jelly","shine","","happy","smile","","U"],
["Shark","sq","#6f8fb5","#ffffff","","fin+fins","belly","","angry","sharkteeth","","R"],
["Whale","wide","#4d7bd9","#cfe3ff","","spout+fins","whalebelly","","happy","smile","","U"],
["Dolphin","egg","#7fb2e5","#e0f0ff","","fin+fins","belly","","sparkle","smile","","C"],
["Clownfish","sq","#ff8a2a","#ffffff","#2b2b3d","fins","clownbands","","dot","o","","C"],
["Turtle","round","#7bcf6a","#f2e0a8","","","","","dot","smile","turtleshell","U"],
["Starfish","star","#ff9f6b","#ffd0b0","","","lightdots","","dot","smile","","C"],
["Narwhal","egg","#9fb7ff","#e3eaff","","narhorn+fins","belly","","sparkle","smile","","L"],
["Otter","sq","#9a6a45","#f2dcc0","","smallround","face","dognose+whiskers","happy","cat","","U"],
["Lobster","tall","#e8423a","#ff9f8f","","feelers+claws","segments","","dot","smile","","U"],
["Squid","tall","#ffb3c6","","","squidtop+tentacles","dinospots","","dot","o","","C"],
["Anglerfish","round","#3a3f6b","#ffe566","","lure+fins","","","big","sharkteeth","","R"],
["Manta Ray","wide","#4a5a8a","#e6ecff","","manta","belly","","happy","smile","","U"],
["Axolotl","sq","#ffb3d1","#ff7aa8","","gills","","","dot","smile","","E"],
["Kraken King","round","#7a3dd9","#c9a6ff","","tentacles","dinospots","","angry","fang","crown","M"]]],
["Wild Savanna","#ffe0ae",[
["Lion","sq","#ffbe4d","#fff0c8","#c96a1e","mane+bear","muzzle","dognose+whiskers","dot","smile","","R"],
["Tiger","sq","#ff8a2a","#ffffff","#2b2b3d","cat","tiger+muzzle","catnose","angry","smirk","","E"],
["Elephant","round","#a9b2c9","","","elephant","","trunk","dot","none","","C"],
["Giraffe","tall","#ffcf5c","#ffe9a8","#d9883a","giraffe","giraffe+muzzle","nostrils","sleepy","smile","","U"],
["Zebra","tall","#ffffff","#7a7488","#3a3550","horse+mane2","zebra+muzzle","nostrils","dot","smile","","U"],
["Hippo","wide","#b39ddb","#d9c8f5","","smallround","","hippo","dot","none","","C"],
["Rhino","sq","#9ea7b8","","","cat","","rhinohorn","angry","flat","","U"],
["Monkey","round","#9a6a45","#f2d0a8","","monkey","monkeyface","nostrils","dot","grin","","C"],
["Gorilla","wide","#4a4458","#8a8199","","","face","nostrils","angry","flat","","U"],
["Panda","round","#ffffff","#2b2b3d","","bearc2","panda","dognose","big","smile","","L"],
["Koala","round","#aab2c4","#f2f4f8","","koala","","koalanose","dot","smile","","U"],
["Sun King","sq","#ffd43b","#fff6c2","#ff7a1f","mane+bear","muzzle","dognose+whiskers","sparkle","grin","crown","M"],
["Leopard","sq","#ffd166","#fff4d6","#5a3a22","cat","leopard+muzzle","catnose","dot","cat","","U"],
["Meerkat","tall","#d9b07a","#f4e0c2","#6b4a2e","smallround","meerkat+muzzle","dognose","big","smile","","C"],
["Flamingo","egg","#ff8fc0","","","","","flamingobeak","dot","none","","U"],
["Toucan","egg","#2b2b3d","#ffffff","","","face","toucan","dot","none","","R"],
["Parrot","egg","#3ddc84","#ffe066","","parrotcrest","face","hookbeak","dot","none","","U"],
["Sloth","round","#b5a08a","#efe2cf","#6b5a4a","","slothface","dognose","dot","smile","","E"]]],
["Snack Shack","#ffd6ea",[
["Donut","round","#e8b06a","#ff8fc3","","","frosting","","dot","smile","","C"],
["Cupcake","sq","#ffe0f0","#4dc9f6","","","wrapper","","happy","smile","cherry","U"],
["Toast","sq","#c98b4f","#f8dca8","","","crust","","dot","smile","butter","C"],
["Cheese","sq","#ffd93d","","#f0b90b","","holes","","sleepy","smirk","","C"],
["Pizza","tri","#ffd36a","#ff5c4d","#d9884a","","pizza","","dot","tongue","","U"],
["Burger","sq","#e8a04d","","","","burger","","happy","smile","","U"],
["Sushi","wide","#ffffff","#ff9a76","#2b3a3a","","sushi","","dot","smile","","L"],
["Rainbow Cake","sq","#ffffff","#ffffff","","","rainbow+frosting","","sparkle","smile","candle","M"],
["Cookie","round","#e0a96d","","#5a3a2a","","chips","","dot","grin","","C"],
["Waffle","sq","#f2b45a","","#d98b2f","","waffle","","dot","smile","butter","C"],
["Pancakes","wide","#f2c27a","#8a4a1e","","","stack","","happy","smile","butter","U"],
["Popcorn","tall","#fff6d6","","","","popcornbox","","dot","o","popcorn","U"],
["Strawberry","round","#ff4d6d","","#ffe066","leaf","seeds","","sparkle","smile","","C"],
["Watermelon","wide","#ff6b7a","#6fd65f","#2b2b3d","","melon","","dot","grin","","U"],
["Avocado","egg","#6fbf4a","#e9f7b8","#8a5a3c","","avocado","","dot","none","","R"],
["Fried Egg","blob","#ffffff","#ffd23d","","","yolk","","happy","cat","","C"],
["Ice Pop","tall","#7fd8ff","#ff8fc3","","stick","poptop","","dot","tongue","","U"],
["Boba Tea","tall","#e8d2b8","#ffffff","#3a2a2a","","boba","","sparkle","smile","straw","E"]]],
["Spooky Hollow","#ddd0ff",[
["Ghost","ghost","#ffffff","","","","","","dot","o","","C"],
["Pumpkin","wide","#ff8a1f","","#d9640a","stem","pumpkin","","jack","jack","","C"],
["Vampire","sq","#e8e3f5","#3a2a4a","","","widowpeak","","dot","fang","collar","L"],
["Mummy","sq","#f2ead6","","#cfc3a0","","wraps","","dot","flat","","U"],
["Zombie","sq","#9be07a","","#6aa84f","","stitches+patch","","zombie","zigzag","","U"],
["Witch","blob","#b39ddb","","","","","","dot","smirk","witch","R"],
["Skeleton","round","#f5f5f0","","","","","skullnose","hollow","teethline","","U"],
["Bat","round","#5a4a7a","#8a7aa8","","batwings+cat","","","big","fang","","C"],
["Franken","sq","#9be07a","#2b2b3d","","bolts","flattop+stitches","","sleepy","flat","","U"],
["Werewolf","tall","#7a6a5a","#b5a08a","","fox","foxface","dognose","angry","fang","","E"],
["Black Cat","sq","#2b2b3d","","","cat","","catnose","cateyes","cat","","C"],
["Spider","round","#3a3550","","","spiderlegs","","","spider","fang","","U"],
["Eyeball","round","#ffffff","","#ff4d4d","","veins","","cyclops","smile","","U"],
["Slime","blob","#7bff9a","#c8ffd6","","","slime","","dot","grin","","C"],
["Goblin","sq","#8fd65f","","","goblin","","","angry","teeth","","U"],
["Imp","round","#ff5c6b","","","devil","","","angry","fang","","C"],
["Crow","egg","#2b2b3d","#4a4a6a","","chicktuft","","beak","big","none","","C"],
["Reaper","ghost","#3a3550","","","","","","glow","none","hood","M"]]],
["Dino Dig","#d0f5c8",[
["T-Rex","sq","#6fd65f","#c8f5a8","","spikes","belly","","dot","sharkteeth","","R"],
["Triceratops","wide","#ff9f6b","#ffd6b8","","trifrill","","trihorns","dot","smile","","U"],
["Stegosaurus","sq","#7fc8ff","#ffcf5c","","plates","belly","","happy","smile","","U"],
["Raptor","tall","#b39ddb","","#7a5ac8","crestfeather","raptorstripes","","angry","teeth","","R"],
["Brontosaurus","tall","#9be07a","","","","dinospots","","sleepy","smile","","C"],
["Pterodactyl","egg","#ff8fb3","","","pterocrest+batwings","","beak","dot","none","","U"],
["Ankylosaurus","wide","#c9a46a","#a8844a","","","armor","","dot","smile","","U"],
["Parasaurus","sq","#ffcf5c","","","crest","belly","nostrils","dot","smile","","C"],
["Spinosaurus","sq","#4dc9b0","#ff8a5c","","sail","","nostrils","angry","teeth","","L"],
["Pachy","round","#ffb870","","","dome","","","dot","smile","","C"],
["Dilopho","sq","#a8e05f","#ff6fa8","","frill","","","dot","fang","","U"],
["Hatchling","egg","#9be07a","","","","","","sparkle","smile","eggshell","C"],
["Baby Rex","round","#7fd8ff","","","spikes","belly","","sparkle","smile","","C"],
["Compy","egg","#ffe066","","","spikes","","","big","smile","","C"],
["Mammoth","round","#a8744f","","","elephant+fur","","trunk+tusks","dot","none","","R"],
["Sabertooth","sq","#f2c27a","#fff1d6","#c98b4f","cat","muzzle","catnose+sabers","angry","smirk","","E"],
["Dodo","egg","#a9b2c9","","","chicktuft","","hookbeak","dot","none","","U"],
["Fossil Rex","sq","#f5ecd6","","#c9a46a","spikes","cracks","","hollow","sharkteeth","crown","M"]]],
["Robo Lab","#cdeefc",[
["Botty","sq","#9ad0e8","","#4a6a8a","antenna1","screen+panel","","screen","screenmouth","","C"],
["Toaster Bot","wide","#d9dfe8","","","toast","vents","","dot","smile","","U"],
["TV Bot","sq","#ff9f43","","","tvantenna","screen","","screen","screenmouth","","U"],
["Gearhead","round","#b8c2d6","","","gear","panel","","big","flat","","C"],
["Drone","wide","#4dc9f6","","","propellers","panel","","cyclops","none","","U"],
["Mech","sq","#ff5c5c","","#2b2b3d","bolts","panel","","dot","flat","visor","R"],
["Sparky","round","#ffe066","","","bolt","","","happy","grin","","C"],
["Byte","sq","#9be07a","","#4f9a45","","circuit","","pixel","pixelmouth","","C"],
["Glitch","sq","#c79bff","","","","glitch","","pixel","zigzag","","R"],
["Chip","wide","#3a3550","","#ffd23d","pins","screen","","screen","screenmouth","","U"],
["Servo","tall","#e8ecf2","","","earpods","panel","","big","smile","","C"],
["Rusty","sq","#d98b4f","","#a85a2f","antenna1","rust+panel","","sleepy","flat","","U"],
["Neon","round","#2b2b3d","","#ff4dd2","","neon+screen","","screen","screenmouth","","L"],
["Cyborg Cat","sq","#ffb3d1","","","metalcat","halfmetal","catnose","cyborg","cat","","E"],
["Laser Bot","sq","#d9dfe8","","","antenna1","panel","","none","flat","laservisor","R"],
["Mini Bot","round","#7fd8ff","","","antenna","","","sparkle","smile","","C"],
["Satellite","round","#e8ecf2","","","panels","panel","","dot","o","","U"],
["Mega Core","sq","#ffd23d","","#ff7a1f","bolts","core+screen","","screen","screenmouth","crown","M"]]],
["Cosmic Crew","#d6d0ff",[
["Zorp","egg","#7bdc6f","","","antenna","","","alien","smile","","C"],
["Astronaut","round","#ffb870","","","","","","dot","smile","helmet","U"],
["Cyclops","sq","#c79bff","","","horns","","","cyclops","grin","","C"],
["Moon","round","#f2f2e6","","#d9d9c8","","craters","","sleepy","smile","","C"],
["Sun","round","#ffd23d","","","sunrays","","","happy","grin","","U"],
["Star","star","#ffe066","","","","","","sparkle","smile","","C"],
["Comet","round","#7fd8ff","","","comettail","","","dot","o","","U"],
["Saturn","round","#ffcf8a","","#e0a05a","","planetbands","","dot","smile","ring","R"],
["Martian","tall","#ff7a5c","","","antenna","dinospots","","alien","flat","","U"],
["Space Cat","sq","#b8c2d6","","","cat","","catnose","sparkle","cat","helmet","R"],
["Space Pup","sq","#d9a066","#fff1dd","","dog","muzzle","dognose","dot","tongue","helmet","U"],
["Meteor","blob","#8a7a6a","","#6a5a4a","","craters","","angry","fang","fire","U"],
["Nebula","ghost","#b48cff","#ff8fd2","","","nebula+stars","","sparkle","smile","","E"],
["UFO Pilot","egg","#9be07a","","","antenna","","","alien","smile","saucer","R"],
["Earthy","round","#4da3ff","#6fd65f","","","earth","","happy","smile","","U"],
["Rocket","tall","#ffffff","#ff4d4d","","rocket","","","dot","smile","","U"],
["Black Hole","round","#1b1b2f","","#8a5cff","","swirl","","big","o","","L"],
["Galaxy Emperor","round","#3a2a7a","#ff8fd2","","","nebula+stars","","sparkle","grin","crown","M"]]],
["Mythic Realm","#ffdcf2",[
["Unicorn","sq","#ffffff","#ffb3e6","","horse+unicorn+mane3","","","sparkle","smile","","R"],
["Dragon","sq","#6fd65f","#ffe066","","horns+batwings","belly","nostrils","angry","fang","","E"],
["Wizard","tall","#8a7bff","","","","","beardlong","dot","none","wizard","U"],
["Knight","sq","#7fb2ff","","","","","","dot","flat","knight","U"],
["Fairy","egg","#ffd1f0","","","fairywings","","","sparkle","smile","tiara","U"],
["Phoenix","egg","#ff7a1f","#ffe066","","flamewings","belly","beak","dot","none","fire","L"],
["Gnome","sq","#ffd2b0","","","","","gnomebeard+rednose","dot","none","gnomehat","C"],
["Troll","wide","#9bb57a","","","goblin","","tusks","sleepy","flat","","C"],
["King","sq","#4d8bff","","","","","mustache","dot","smile","crown","U"],
["Queen","sq","#ff8fc3","","","","","","sparkle","smile","tiara","U"],
["Jester","round","#ffe066","","","","","","happy","grin","jester","C"],
["Golem","wide","#a8a8b8","","#7a7a8a","","cracks","","glow","flat","","U"],
["Pixie","round","#9be0ff","","","fairywings+pointy","","","sparkle","cat","","C"],
["Genie","ghost","#6fa8ff","","","","","mustache","happy","smile","turban","R"],
["Ice Dragon","sq","#bfeaff","#ffffff","","horns+batwings","belly","nostrils","angry","fang","","E"],
["Baby Dragon","round","#ff8fb3","#ffe0ea","","horns+batwings","belly","","sparkle","smile","","C"],
["Pegasus","tall","#ffffff","#eaf6ff","#9fd8ff","horse+wings+mane2","muzzle","nostrils","sparkle","smile","","R"],
["Celestial Dragon","sq","#3a2a7a","#ffd23d","","horns+batwings","stars","","big","fang","crown","M"]]],
["Arena Squad","#c8e0ff",[
["Rookie","blob","#8e9bb0","","","","","","dot","smile","cap","C","#4d8bff"],
["Gamer","blob","#7c4dff","","","","","","dot","grin","headset","C","#4dc9f6"],
["Ninja","blob","#2b2b3d","#ffd2b0","","","ninjaband","","dot","none","headband","U"],
["Pirate","blob","#ff7a5c","","","","","","dot","smirk","pirate+eyepatch","U"],
["Chef","blob","#ffb870","","","","","mustache","happy","smile","chef","C"],
["Cowboy","blob","#d9a066","","","","","","dot","smirk","cowboy+bandananeck","U"],
["Rockstar","blob","#ff4d8d","","#ffd23d","mohawk","","","none","grin","shades","R"],
["DJ","blob","#4dc9f6","","","","","","happy","smile","headphones+cap","U","#ff4d8d"],
["Skater","blob","#6fd65f","","","","","","dot","tongue","beanie","C","#ff9f43"],
["Detective","blob","#c9a46a","","","","","","dot","flat","fedora+monocle","U"],
["Firefighter","blob","#ff5c4d","","","","","","dot","smile","firehelmet","U"],
["Painter","blob","#ffe066","","","","paintdots","","happy","smile","beret","C"],
["Pilot","blob","#9ad0e8","","","","","","dot","smile","aviator","U"],
["Explorer","blob","#a8e05f","","","","","","dot","smile","pith","C"],
["Agent","blob","#3a3f52","","","","","","none","flat","shades+earpiece","L"],
["Diver","blob","#ffd23d","","","","","","dot","o","snorkel","U"],
["Builder","blob","#ff9f43","","","","","","dot","grin","hardhat","C"],
["Champion","blob","#ffd23d","","#ff7a1f","","sparkles","","sparkle","grin","crown+cape","M"]]]
];
EAR.dog={f:g=>both(s=>{const x=60+s*(g.ea+2);return P(`M${x-s*6} ${g.ey-12}Q${x+s*14} ${g.ey-16} ${x+s*16} ${g.F+12}Q${x+s*8} ${g.F+18} ${x+s*2} ${g.F+4}Q${x} ${g.ey} ${x-s*6} ${g.ey-6}Z`,dk(g.c,.75))})};
PACKS.push(["Ultra Vault","linear-gradient(135deg,#3a1d7a,#0f0c29)",[
["Prism Dragon","sq","#7c4dff","#ffe066","","horns+batwings","belly","nostrils","angry","fang","crown","X","","#ff4dd2","#ff8af0","gems"],
["Cosmic Unicorn","sq","#3a2a7a","#ffb3e6","","horse+unicorn+mane3","stars","","big","smile","","X","","#ff8fd2","#b48cff","stars"],
["Inferno Phoenix","egg","#ff3b1f","#ffe066","","flamewings","belly","beak","dot","none","fire","X","","#ffd23d","#ff9f1c","embers"],
["Frost Titan","tall","#bfeaff","#4d8bff","","horns+fur","face","","glow","fang","crown","X","","#4d8bff","#7fe7ff","snow"],
["Pharaoh Cat","sq","#ffd23d","#fff3c2","#2b5bd9","cat","tiger+muzzle","catnose","cateyes","cat","crown","X","","#ff9f1c","#ffe066","coins"],
["Void Reaper","ghost","#1b1b2f","","","","","","glow","none","hood","X","","#5a2a9a","#9b5cff","wisps"],
["Neon Overlord","sq","#1f2440","","#ff4dd2","antenna1","neon+screen","","screen","screenmouth","crown","X","","#5a1a6a","#ff4dd2","pixels"],
["Diamond Golem","wide","#dff7ff","","#7fd8ff","","cracks","","glow","flat","crown","X","","#7fd8ff","#bff4ff","gems"],
["Thunder Wolf","tall","#4d8bff","#dfeaff","","fox+bolt","foxface","dognose","angry","fang","","X","","#9be0ff","#ffe066","bolts"],
["Lava Rex","sq","#ff5c1f","#ffd23d","","spikes","belly","","angry","sharkteeth","fire","X","","#7a1a0a","#ff7a1f","embers"],
["Galaxy Kraken","round","#2a1a5a","#c9a6ff","","tentacles","stars","","big","fang","crown","X","","#4dc9f6","#7c4dff","bubbles"],
["Sakura Fox","sq","#ffd1f0","#ffffff","","fox","foxface","catnose","sparkle","cat","flowercrown","X","","#ff8fc3","#ffb3e6","petals"],
["Crystal Narwhal","egg","#e3eaff","#ffffff","","narhorn+fins","belly","","sparkle","smile","tiara","X","","#c79bff","#d9c8ff","bubbles"],
["Shadow Ninja","blob","#1b1b2f","#ffd2b0","","","ninjaband","","glow","none","headband","X","","#3a3f6b","#ff3b4d","shuriken"],
["Solar Lion","sq","#ffe066","#fff6c2","#ff7a1f","mane+bear","muzzle","dognose+whiskers","sparkle","grin","crown","X","","#ff9f1c","#ffd23d","embers"],
["Jade Dragon","sq","#2fd38a","#e8ffd8","","horns+batwings","belly","nostrils","angry","fang","","X","","#0a7a5a","#7bffb8","leaves"],
["Rainbow Slime","blob","#7bff9a","#c8ffd6","","","slime","","sparkle","grin","crown","X","","#4dc9f6","#ff8fd2","bubbles"],
["Starlight Astro","round","#ffb870","","","","stars","","sparkle","smile","helmet","X","","#ff4d8d","#ffe066","stars"],
["Ghost Captain","blob","#7fe7e0","","","","","","glow","smirk","pirate+eyepatch","X","","#2a6a7a","#7fffe8","wisps"],
["Candy Queen","sq","#ff8fc3","#ffffff","","","frosting","","sparkle","smile","tiara","X","","#ffd1f0","#ffb3e6","hearts"],
["Mecha Shark","sq","#8e9bb0","#d9dfe8","","fin+fins","belly+panel","","none","sharkteeth","laservisor","X","","#3a3f52","#ff2f4d","bubbles"],
["Celestial Owl","egg","#3a2a7a","#7c4dff","","tuft","owlface+stars","beak","big","none","crown","X","","#7c4dff","#b48cff","stars"],
["Golden Panda","round","#fff3c2","#2b2b3d","","bearc2","panda","dognose","big","smile","crown","X","","#ffd23d","#ffe066","coins"],
["Supernova","round","#ffd23d","","","sunrays","","","happy","grin","crown","X","","#ff2f8e","#ff8a1f","embers"],
["Cookie Legend","round","#e8b06a","#5a3a2a","#5a3a2a","","chips+frosting","","sparkle","grin","crown+cape","X","","#a8642e","#ffd23d","crumbs"]]]);

// Rarity tiers. weight = chance (in %) that a random roll lands on this tier.
// Ultra (0.1) is 10x rarer than Mythic (1).
const RARITIES={
 C:{key:"common",name:"Common",color:"#8a8fa8",price:20,weight:40},
 U:{key:"uncommon",name:"Uncommon",color:"#2fb86b",price:30,weight:27},
 R:{key:"rare",name:"Rare",color:"#2f7bff",price:45,weight:18},
 E:{key:"epic",name:"Epic",color:"#8a3dff",price:60,weight:9.9},
 L:{key:"legendary",name:"Legendary",color:"#ff8a1f",price:75,weight:4},
 M:{key:"mythic",name:"Mythic",color:"#ff2f8e",price:90,weight:1},
 X:{key:"ultra",name:"Ultra",color:"#ff00d4",price:100,weight:0.1}
};
const LIGHTFACE=new Set(["face","owlface","ninjaband","monkeyface","slothface","screen"]);
// Ultra particle effects: one small shape per particle, drawn around (0,0).
const FX={
embers:(i)=>D(0,0,1.8+i%3,i%2?"#ffd23d":"#ff7a1f"),
snow:(i)=>star4(0,0,3+i%3,"#ffffff"),
stars:(i)=>star4(0,0,3+i%3,i%2?"#fff6a0":"#ffffff"),
gems:(i)=>P("M0 -5L4 0L0 5L-4 0Z",["#ff4dd2","#4dc9f6","#7bff9a","#ffe066"][i%4],'stroke-width="1.5"'),
coins:(i)=>`<circle r="4.5" fill="#ffd23d" stroke="#c98a00" stroke-width="1.5"/><path d="M0 -2.2V2.2" stroke="#c98a00" stroke-width="1.3"/>`,
wisps:(i,a)=>D(0,0,4+i%3,a,.5),
pixels:(i,a)=>Rn(-2.5,-2.5,5,5,0,i%2?a:"#5ff2ff"),
bolts:(i)=>P("M1 -6L-3 1H0L-1 6L4 -1H1Z","#ffe066",'stroke-width="1.2"'),
bubbles:(i)=>`<circle r="${3+i%3}" fill="#ffffff" fill-opacity=".15" stroke="#fff" stroke-width="1.4"/>`,
petals:(i)=>Ed(0,0,3.5,2,i%2?"#ffb3d9":"#ff8fc3",30),
leaves:(i)=>Ed(0,0,4.5,2,i%2?"#7bdc6f":"#2fd38a",-30),
hearts:(i)=>Pn("M0 4C-6 0 -5 -5 -2 -5C-1 -5 0 -4 0 -3C0 -4 1 -5 2 -5C5 -5 6 0 0 4Z",i%2?"#ff4d8d":"#ff8fc3"),
shuriken:(i)=>star4(0,0,5,"#2b2b3d")+D(0,0,1.2,"#ff3b4d"),
crumbs:(i)=>i%3==0?C(0,0,4,"#e0a96d",'stroke-width="1.5"')+D(-1,-1,1,"#5a3a2a")+D(1.5,1,.8,"#5a3a2a"):Rn(-2,-2,4,3.5,1,i%2?"#c98b4f":"#5a3a2a",1,i*25)
};
EYES.gem=g=>both(s=>{const x=60+s*g.ex;return E(x,g.F,6.8,8.5,`url(#${g.k}e)`,0,'stroke-width="2.5"')+D(x,g.F+1,2.6,INK)+D(x+2,g.F-3.2,2.4,"#fff")+D(x-2,g.F+3.5,1.2,"#fff")});
const sp=s=>(s||"").split("+").filter(Boolean);
// Animated rarity backgrounds: each tier gets richer, Ultra is the most extreme.
const TIER_BG={
 C:{a:"#f7f9fd",b:"#c3cde0",glow:"#ffffff",dots:5},
 U:{a:"#effff3",b:"#5cc982",glow:"#ffffff",dots:7,pulse:1},
 R:{a:"#eef5ff",b:"#3b7bff",glow:"#cfe4ff",dots:6,pulse:1,rays:[8,.22,40],tw:3},
 E:{a:"#f6ecff",b:"#6a2bff",glow:"#e6d2ff",pulse:1,rays:[12,.3,28],tw:4,ring:1,fx:"gems",n:8},
 L:{a:"#fff7d6",b:"#ff8a00",glow:"#ffe9a0",pulse:1,rays:[12,.38,22],rays2:1,tw:5,ring:1,fx:"embers",n:10,ped:"#ffd23d"},
 M:{a:"#ff9fd0",b:"#8a0a52",glow:"#ffc2e6",pulse:1,rays:[14,.42,18],rays2:1,tw:6,ring:2,fx:"stars",n:12,ped:"#ff6fc2",bob:1},
 X:{a:"#5a2aa8",b:"#0f0c29",glow:"#b48cff",tw:6,stars:1}
};
function raySet(n,len,col,op,cy,off=0,w=.09){let r="";for(let i=0;i<n;i++){const t=i*2*Math.PI/n+off,a1=t-w,a2=t+w;r+=Pn(`M60 ${cy}L${(60+Math.sin(a1)*len).toFixed(1)} ${(cy-Math.cos(a1)*len).toFixed(1)}L${(60+Math.sin(a2)*len).toFixed(1)} ${(cy-Math.cos(a2)*len).toFixed(1)}Z`,col,op)}return r}
const spin=(cy,dur,rev)=>`<animateTransform attributeName="transform" type="rotate" from="${rev?360:0} 60 ${cy}" to="${rev?0:360} 60 ${cy}" dur="${dur}s" repeatCount="indefinite"/>`;
function particles(type,count,col,b,shape){const down=["snow","petals","leaves","crumbs"].includes(type),PX=[2,118,12,108,22,98,-2,122,30,90,40,80];let o="";for(let i=0;i<count;i++){const y0=down?b.T-24+(i*7)%22:b.B+2-(i*9)%34,dy=down?66:-66,dur=(3+(i%4)*.7).toFixed(1),beg=(i*.45).toFixed(2);o+=`<g transform="translate(${PX[i%PX.length]} ${y0})"><g opacity="0">${shape(i)}<animateTransform attributeName="transform" type="translate" values="0 0;${i%2?5:-5} ${dy/2};0 ${dy}" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;1;0" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/></g></g>`}return o}
function bgLayer(rc,b,k){
 const t=TIER_BG[rc],cy=(b.T+b.B)/2;
 let defs=`<radialGradient id="${k}bg" cx=".5" cy=".46" r=".78"><stop offset="0" stop-color="${t.a}"/><stop offset="1" stop-color="${t.b}"/></radialGradient>`
  +`<radialGradient id="${k}bgl"><stop offset="0" stop-color="${t.glow}" stop-opacity=".95"/><stop offset="1" stop-color="${t.glow}" stop-opacity="0"/></radialGradient>`;
 let back=`<rect x="-10" y="-26" width="140" height="154" rx="16" fill="url(#${k}bg)"/>`,front="";
 back+=`<circle cx="60" cy="${cy}" r="58" fill="url(#${k}bgl)"${t.pulse?"":` opacity=".7"`}>${t.pulse?`<animate attributeName="r" values="52;62;52" dur="3s" repeatCount="indefinite"/>`:""}</circle>`;
 if(t.rays){back+=`<g>${raySet(t.rays[0],86,"#ffffff",t.rays[1],cy)}${spin(cy,t.rays[2])}</g>`;if(t.rays2)back+=`<g>${raySet(8,86,t.glow,t.rays[1]*.6,cy,.3,.14)}${spin(cy,t.rays[2]*1.4,1)}</g>`}
 if(t.ring)for(let i=0;i<t.ring;i++){const r=46+i*10;back+=`<circle cx="60" cy="${cy}" r="${r}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" stroke-dasharray="${i?"2 6":"10 7"}">${spin(cy,i?14:20,i)}</circle>`}
 if(t.stars)back+=[[0,-12],[118,-6],[10,108],[112,112],[30,-18],[96,4],[-4,60],[124,72]].map((p,i)=>`<g opacity=".3">${star4(p[0],p[1],1.6+i%3,"#ffffff")}<animate attributeName="opacity" values=".2;1;.2" dur="${2+i%3}s" begin="${i*.3}s" repeatCount="indefinite"/></g>`).join("");
 if(t.ped){const py=b.B+11;back+=`<ellipse cx="60" cy="${py}" rx="46" ry="9" fill="${t.ped}" fill-opacity=".5"/><ellipse cx="60" cy="${py}" rx="40" ry="7" fill="none" stroke="#fff" stroke-width="1.8" stroke-dasharray="5 5"><animate attributeName="stroke-dashoffset" values="0;-20" dur="2s" repeatCount="indefinite"/></ellipse>`}
 if(t.dots)back+=particles("up",t.dots,"#fff",b,i=>D(0,0,2+i%3,"#ffffff",.75));
 if(t.tw)front+=[[6,cy-34],[114,cy-24],[12,cy+26],[110,cy+30],[60,b.T-22],[-2,cy],[122,cy+4]].slice(0,t.tw).map((p,i)=>`<g opacity="0">${star4(p[0],p[1],3+i%3,"#ffffff")}<animate attributeName="opacity" values="0;1;0" dur="2.2s" begin="${(i*.55).toFixed(2)}s" repeatCount="indefinite"/></g>`).join("");
 if(t.fx)front+=particles(t.fx,t.n,t.glow,b,i=>FX[t.fx](i,t.glow));
 return{defs,back,front,bob:!!t.bob};
}
function draw(ch,k,opt={}){
 const [name,bn,c,c2,c3,ear,pat,face,eye,mouth,acc,rc,ac,c4,aura,fxt]=ch,b=BODIES[bn],ultra=rc==="X";
 const g=Object.assign({},b,{c,c2:c2||lt(c,.55),c3:c3||dk(c,.6),k,ac});
 g.ci=c2||lt(c,.55);g.y=g.F+15;
 const ears=sp(ear),pats=sp(pat),faces=sp(face),accs=sp(acc);
 const lf=pats.some(p=>LIGHTFACE.has(p));
 g.dark=lum(c)<.3&&!lf; g.ink=g.dark?"#fff":INK;
 g.under=pats.some(p=>["face","owlface","monkeyface","slothface"].includes(p))?g.c2:c;
 let e=eye; if(g.dark&&(e=="dot"||e=="sparkle"))e="big"; if(ultra&&["dot","sparkle","big"].includes(e))e="gem";
 const miss=x=>{throw new Error("PackMascots: unknown part "+x+" in "+name)};
 let back="",front="",nofeet=b.nofeet;
 ears.forEach(n=>{const f=EAR[n];if(!f)miss(n);if(f.nf)nofeet=1;if(f.b)back+=f.b(g);if(f.f)front+=f.f(g)});
 let accB="",accF="";
 accs.forEach(n=>{const f=ACC[n];if(!f)miss(n);if(f.b)accB+=f.b(g);if(f.f)accF+=f.f(g)});
 const feet=nofeet?"":both(s=>E(60+s*15,b.B+3,11,7,dk(c,.8)));
 const cheeks=["screen","glow","hollow","pixel","none","jack","cyclops"].includes(e)||g.dark?"":both(s=>Ed(60+s*(g.ex+10),g.F+9,5.5,3.5,"#ff6f9f",0,.45));
 let defs=`<clipPath id="${k}"><path d="${b.d}"/></clipPath>`,fill=c,under="",glow="",sheen="",fx="",parts="",bob="",bgB="",bgF="";
 const bgl=opt.background===false?null:bgLayer(rc,b,k);
 if(bgl){defs+=bgl.defs;bgB=bgl.back;bgF=bgl.front;if(bgl.bob)bob=`<animateTransform attributeName="transform" type="translate" values="0 0;0 -3;0 0" dur="3s" repeatCount="indefinite"/>`}
 if(ultra){
  const cy=(b.T+b.B)/2;
  defs+=`<linearGradient id="${k}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${lt(c,.25)}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${c4}"/></linearGradient>`
   +`<radialGradient id="${k}e" cx=".5" cy=".62" r=".65"><stop offset="0" stop-color="${lt(aura,.55)}"/><stop offset=".55" stop-color="${aura}"/><stop offset="1" stop-color="${dk(aura,.4)}"/></radialGradient>`
   +`<radialGradient id="${k}a"><stop offset="0" stop-color="${aura}" stop-opacity=".95"/><stop offset=".5" stop-color="${aura}" stop-opacity=".35"/><stop offset="1" stop-color="${aura}" stop-opacity="0"/></radialGradient>`
   +`<linearGradient id="${k}h" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  fill=`url(#${k}g)`;
  let rays="";for(let i=0;i<12;i++){const a1=i*Math.PI/6-.09,a2=i*Math.PI/6+.09;rays+=Pn(`M60 ${cy}L${(60+Math.sin(a1)*78).toFixed(1)} ${(cy-Math.cos(a1)*78).toFixed(1)}L${(60+Math.sin(a2)*78).toFixed(1)} ${(cy-Math.cos(a2)*78).toFixed(1)}Z`,aura,.5)}
  let rays2="";for(let i=0;i<8;i++){const a1=i*Math.PI/4+.2,a2=i*Math.PI/4+.42;rays2+=Pn(`M60 ${cy}L${(60+Math.sin(a1)*80).toFixed(1)} ${(cy-Math.cos(a1)*80).toFixed(1)}L${(60+Math.sin(a2)*80).toFixed(1)} ${(cy-Math.cos(a2)*80).toFixed(1)}Z`,"#ffffff",.16)}
  const py=b.B+11;
  under=`<circle cx="60" cy="${cy}" r="72" fill="url(#${k}a)"/><g>${rays}<animateTransform attributeName="transform" type="rotate" from="0 60 ${cy}" to="360 60 ${cy}" dur="18s" repeatCount="indefinite"/></g><g>${rays2}<animateTransform attributeName="transform" type="rotate" from="360 60 ${cy}" to="0 60 ${cy}" dur="24s" repeatCount="indefinite"/></g>`
   +`<ellipse cx="60" cy="${py}" rx="50" ry="10" fill="${aura}" fill-opacity=".38"/><ellipse cx="60" cy="${py}" rx="45" ry="8" fill="none" stroke="${lt(aura,.4)}" stroke-width="2" stroke-dasharray="6 5"><animate attributeName="stroke-dashoffset" values="0;-22" dur="1.6s" repeatCount="indefinite"/></ellipse><ellipse cx="60" cy="${py}" rx="30" ry="5" fill="#fff" fill-opacity=".4"><animate attributeName="fill-opacity" values=".25;.55;.25" dur="2.8s" repeatCount="indefinite"/></ellipse>`;
  bob=`<animateTransform attributeName="transform" type="translate" values="0 0;0 -4;0 0" dur="2.8s" repeatCount="indefinite"/>`;
  const down=["snow","petals","leaves","crumbs"].includes(fxt),PX=[2,118,12,108,22,98,-2,122,30,90];
  if(fxt){if(!FX[fxt])miss(fxt);for(let i=0;i<10;i++){const y0=down?b.T-24+(i*7)%22:b.B+2-(i*9)%34,dy=down?66:-66,dur=(3+(i%4)*.7).toFixed(1),beg=(i*.45).toFixed(2);parts+=`<g transform="translate(${PX[i]} ${y0})"><g opacity="0">${FX[fxt](i,aura)}<animateTransform attributeName="transform" type="translate" values="0 0;${i%2?5:-5} ${dy/2};0 ${dy}" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;1;0" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/></g></g>`}}
  glow=`<path d="${b.d}" fill="none" stroke="${aura}" stroke-width="14" stroke-opacity=".55" stroke-linejoin="round"/>`;
  sheen=`<rect x="-70" y="-40" width="34" height="220" fill="url(#${k}h)" transform="rotate(22 60 70)"><animate attributeName="x" values="-70;150;150" dur="3.2s" repeatCount="indefinite"/></rect>`;
  fx=[[8,cy-30,6,0],[112,cy-18,5,.7],[14,cy+30,4,1.3],[106,cy+34,6,1.9],[60,b.T-22,4,2.4]].map(p=>`<g opacity="0">${star4(p[0],p[1],p[2],"#fff")}<animate attributeName="opacity" values="0;1;0" dur="2.4s" begin="${p[3]}s" repeatCount="indefinite"/></g>`).join("")
   +P(`M60 ${b.B-2}L66 ${b.B+5}L60 ${b.B+12}L54 ${b.B+5}Z`,aura,'stroke-width="3"')+Ed(58.5,b.B+3,1.5,2.5,"#fff",0,.9);
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -26 140 154" role="img" aria-label="${name}"><defs>${defs}</defs>`
 +bgB+under+`<ellipse cx="60" cy="${b.B+10}" rx="34" ry="5" fill="#000" fill-opacity=".13"/>`
 +`<g>`+bob+feet+accB+back+glow+`<path d="${b.d}" fill="${fill}"/>`
 +`<g clip-path="url(#${k})">`+pats.map(p=>PAT[p]?PAT[p](g):miss(p)).join("")
 +`<path d="M-10 ${b.F+24}Q60 ${b.F+34} 130 ${b.F+24}V140H-10Z" fill="#000" fill-opacity=".08"/>`
 +Ed(60-b.W*.45,b.T+13,10,6,"#fff",-25,.5)+sheen+(ultra?`<path d="${b.d}" fill="none" stroke="${lt(aura,.3)}" stroke-width="7" stroke-opacity=".6"/>`:"")+`</g>`
 +`<path d="${b.d}" fill="none" ${SW}/>`+front+cheeks
 +(EYES[e]?EYES[e](g):miss(e))+(MOUTH[mouth]?MOUTH[mouth](g):miss(mouth))
 +faces.map(f=>FACE[f]?FACE[f](g):miss(f)).join("")+accF+fx+`</g>`+parts+bgF+`</svg>`;
}
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const CHARACTERS=[],SPECS={};
PACKS.forEach(p=>p[2].forEach(ch=>{const r=RARITIES[ch[11]],n=CHARACTERS.length+1;const o={id:slug(ch[0]),number:n,name:ch[0],pack:p[0],packBackground:p[1],rarity:r.key,rarityName:r.name,rarityColor:r.color,price:r.price,ultra:ch[11]==="X"};CHARACTERS.push(o);SPECS[o.id]=ch}));
let uid=0;
/** SVG markup for a character (id string, number, or character object).
 *  options.background: true (default) draws the animated rarity background; false gives a transparent skin. */
function renderSVG(ref,options={}){const c=typeof ref==="object"?ref:typeof ref==="number"?CHARACTERS[ref-1]:CHARACTERS.find(x=>x.id===ref);if(!c)throw new Error("PackMascots: no character "+ref);return draw(SPECS[c.id],"pm"+(++uid),options)}
/** Data URL for an <img src>, canvas drawImage, or a game texture loader. */
function renderDataURL(ref,options={}){return"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(renderSVG(ref,options))}
/** Pick a random character: first a rarity tier by weight, then a character in it. */
function rollRandom(rng=Math.random){const tiers=Object.values(RARITIES),tot=tiers.reduce((a,t)=>a+t.weight,0);let x=rng()*tot,t=tiers[tiers.length-1];for(const q of tiers){if((x-=q.weight)<0){t=q;break}}const pool=CHARACTERS.filter(c=>c.rarity===t.key);return pool[Math.floor(rng()*pool.length)]}
const getById=id=>CHARACTERS.find(c=>c.id===id);
const getByRarity=key=>CHARACTERS.filter(c=>c.rarity===key);
const getByPack=name=>CHARACTERS.filter(c=>c.pack===name);
return {version:"1.2.0",RARITIES,PACKS:PACKS.map(p=>({name:p[0],background:p[1]})),CHARACTERS,renderSVG,renderDataURL,rollRandom,getById,getByRarity,getByPack};
})();
if(typeof module==="object"&&module.exports)module.exports=PackMascots;
if(typeof window!=="undefined")window.PackMascots=PackMascots;
