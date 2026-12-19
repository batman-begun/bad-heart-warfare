// Handmade faceted hard-surface library. Meshes are baked and cached per archetype.
// One vertex-colored draw per rigid assembly, including the moving parts.
import * as T from './three.module.js';

const pi = Math.PI, sides = [-1,1];
const cache = new Map(), palette = new Map();
// Cool ceramic composite, blackened steel, amber signal strips and coated optics.
const dark=0x202833, rubber=0x161922, ink=0x070f19, rim=0xa5b4ba, steel=0x52636f, gun=0x303c49,
 olive=0x485968, sage=0x93a2a8, moss=0x34414d, tan=0xa89c84, red=0xdd4119, gold=0xff8833,
 glass=0x12384e, ice=0x558ca4, white=0xc8d3cf, naval=0x738997,
 lens=0x40cce9, beam=0xffedca, trim=0xb26e3b, edge=0x81919b;
const enamel = new T.MeshPhongMaterial({vertexColors:true, side:T.DoubleSide, specular:0x434c58, shininess:38});
const oct=[[ -.72,-1],[.72,-1],[1,-.55],[1,.58],[.7,1],[-.7,1],[-1,.58],[-1,-.55]];
const cube=[[-1,-1],[1,-1],[1,1],[-1,1]];
const V = (x,y,z)=>new T.Vector3(x,y,z);
function tone(c){
  if(!palette.has(c)){
    let value = new T.Color(c);
    if(c===red||c===gold||c===lens||c===beam)value.multiplyScalar(2.15);
    palette.set(c,value.toArray());
  }
  return palette.get(c);
}
class Surface {
  p=[]; rgb=[];
  tri(a,b,c,C) {
    this.p.push(...a,...b,...c);
    const t=tone(C);this.rgb.push(...t,...t,...t);
  }
  quad(a,b,c,d,C){this.tri(a,b,c,C);this.tri(a,c,d,C)}
  // Loft closed profiles with independent tones per longitudinal strip.
  shell(rings,C){
    const n=rings[0].length;
    for(let j=1;j<rings.length;j++){
      let a=rings[j-1],b=rings[j], c=Array.isArray(C)?C[j-1]:C;
      for(let i=0;i<n;i++){
        const k=(i+1)%n;
        this.quad(a[i],a[k],b[k],b[i],c);
      }
    }
    let a=rings[0],b=rings.at(-1);
    for(let i=2;i<n;i++){
      this.tri(a[0],a[i],a[i-1],Array.isArray(C)?C[0]:C);
      this.tri(b[0],b[i-1],b[i],Array.isArray(C)?C.at(-1):C);
    }
  }
  // Cross sections: Z, center Y, width, height, center X.
  body(stations,C,profile=oct){
    this.shell(stations.map(([z,y,w,h,x=0])=>profile.map(([a,b])=>[x+a*w*.5,y+b*h*.5,z])),C);
  }
  // Deck sections: base height, width, length, forward offset, lateral offset.
  deck(stations,C,profile=oct){
    this.shell(stations.map(([y,w,d,z=0,x=0])=>profile.map(([a,b])=>[x+a*w*.5,y,z+b*d*.5])),C);
  }
  box(x,y,z,w,h,d,c){
    this.body([[z-d/2,y,w,h,x],[z+d/2,y,w,h,x]],c,cube);
  }
  rod(a,b,r,c,n=8,top=r){
    const A=V(...a),B=V(...b),f=B.clone().sub(A).normalize(),
      x=f.clone().cross(Math.abs(f.y)>.9?V(1,0,0):V(0,1,0)).normalize(), y=f.clone().cross(x);
    const ring=(o,s)=>Array.from({length:n},(_,i)=>{
      let t=i*2*pi/n;
      return o.clone().addScaledVector(x,s*Math.cos(t)).addScaledVector(y,s*Math.sin(t)).toArray();
    });
    this.shell([ring(A,r),ring(B,top)],c);
  }
  panel(shape,height,c){this.shell([shape,shape.map(([x,y,z])=>[x,y+height,z])],c)}
  bake(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }
}
function cannon(s,x,y,z,len,r){
  // raised barrel
  const part=(a,b,rad,C,tip=rad)=>s.rod([x,y+len*.045*a,z+a*len],[x,y+len*.045*b,z+b*len],r*rad,C,10,r*tip);
  part(0,.28,1.6,moss,1.45);part(.28,.94,1.08,gun,.86);
  part(.56,.65,1.24,steel);part(.82,.866,1.02,trim);
  if(len>3){
    part(.273,.309,1.55,dark);part(.315,.355,1.35,rim);
    part(.414,.465,1.27,steel);part(.645,.665,1.24,dark);
    part(.868,.927,1.06,dark);
    s.body([[z+.13*len,y+.045*len*.13,.79,.76,x],[z+.335*len,y+.045*len*.335,.64,.55,x],[z+.47*len,y+.045*len*.47,.395,.36,x]],[gun,steel]);
    s.box(x,y+.36,z+.29*len,.248,.043,.476,dark);
  }
  part(.93,1,1.28,steel);part(1,1.01,.85,ink);
}
function vehicle(s,id){
  const mb=id==='armor-mbt',guard=id==='armor-guard',tracked=id==='ugv-tracked',
    ifv=id==='armor-ifv',apc=id==='armor-apc',light=id==='armor-light',
    wheel=apc||light||id==='ugv-wheeled', bot=id.startsWith('ugv'), mini=id==='ugv-crawler';
  const w=mb?5:guard?4.7:mini?2.3:bot?3.5:4, d=mb?7:guard?6.6:mini?2.8:bot?4.2:light?5.3:6.4, h=w*.28;
  const base=mb?0x536677:guard?0x384552:bot?0x495662:light?0x847b6b:apc?0x646f77:0x596771,
    lightC=bot?0x83959e:mb?0x86949a:guard?0x687d85:light?tan:0x82959b;
  for(const k of sides){
    let X=w*.394*k;
    const count=wheel?(light||bot?3:4):6, rad=wheel?h*.45:h*.327;
    if(!wheel){
      s.body([[-d*.49,h*.56,.18*w,.42*h,X],[-d*.385,h*.44,.18*w,.87*h,X],[d*.36,h*.44,.18*w,.87*h,X],[d*.5,h*.65,.18*w,.41*h,X]],rubber,cube);
      s.box(X,h*.47,0,.183*w,.65*h,.77*d,dark);
      for(let i=0;i<6;i++)s.box(X,h*(.485+.074*i),d*(.488-.022*i),.183*w,.038*h,.038*d,steel);
    }
    for(let i=0;i<count;i++){
      let z=d*(i/(count-1)-.5)*(wheel?.74:.7),y=rad+(wheel?.005:.075);
      const hub=(a,b,r,c)=>s.rod([X+k*a*w,y,z],[X+k*b*w,y,z],r,c,10);
      hub(-.081,.099,rad,wheel?rubber:ink);hub(.099,.105,rad*.72,base);
      hub(.105,.11,rad*.4,gun);hub(.11,.114,rad*.21,rim);
    }
    s.box(X,h*.95,0,w*.207,h*.14,d*.995,base);
    if(!wheel){
      for(let i=0;i<6;i++){
        const Z=(i-2.5)*d*.159;
        s.box(k*w*.49,h*.85,Z,w*.043,h*.39,d*.152,i%4===1?moss:base);
        s.box(k*w*.507,h*.98,Z,w*.017,.045,d*.118,lightC);
      }
    }
    s.box(X,h*1.025,d*.47,w*.181,h*.124,.22,gun);
    // Compact LED headlights recessed in an angular protective housing.
    s.box(X,h*1.03,d*.493,w*.148,h*.099,.065,ink);
    s.box(X-.012*w*k,h*1.038,d*.5,w*.084,h*.035,.05,beam);
    s.box(X+.052*w*k,h*1.023,d*.5,w*.017,h*.065,.05,gold);
    s.body([[-.13*d,h*1.109,.14*w,.16*h,X],[.263*d,h*1.139,.185*w,.236*h,X],[.46*d,h*1.103,.163*w,.062*h,X]],[base,lightC]);
    for(let j=0;j<6;j++)s.box(X,h*1.194+j*.004*h,d*(.012+j*.036),.123*w,.019*h,.019*d,gun);
    if(!wheel){
      for(let j=0;j<6;j++){
        const Z=(j-2.5)*d*.159, Y=h*(j%2?.795:.818);
        s.deck([[Y-h*.205,.032*w,d*.145,Z,k*w*.508],[Y+h*.041,.051*w,d*.145,Z,k*w*.505],[Y+h*.165,.037*w,d*.124,Z-.017*d,k*w*.49]], [j%3===0?steel:gun,j===4?lightC:base]);
        s.box(k*w*.534,Y,Z,.007*w,.04*h,.088*d,j===3?trim:edge);
      }
      // Faceted front fenders clear of the road wheels.
      s.body([[.374*d,.875*h,.205*w,.425*h,X],[.482*d,.769*h,.203*w,.339*h,X],[.511*d,.716*h,.179*w,.174*h,X]],[base,gun]);
      s.box(X,.743*h,.513*d,.131*w,.035*h,.016*d,steel);
    }
  }
  s.body([[-.48*d,h*.905,w*.74,h*.72],[-.3*d,h*.925,w*.83,h*.8],[.3*d,h*.92,w*.82,h*.81],[.484*d,h*.92,w*.66,h*.35]], [base,base,lightC]);
  s.box(0,h*.836,d*.484,w*.36,h*.08,.055,gun);
  for(let i=-3;i<=3;i++)s.box(i*w*.075,h*1.337,-.376*d,.052*w,.05,.123*d,gun);
  for(let k of sides){
    s.box(k*w*.32,h*1.31,d*.23,.1*w,.15,.26*d,base);
    // Segmented glacis armor follows the rake of the hull.
    for(let j=0;j<3;j++){
      let X=(.053+j*.101)*k*w;
      s.body([[.26*d,h*1.312,.098*w,.087*h,X],[.375*d,h*1.231,.098*w,.126*h,X],[.478*d,h*1.09,.095*w,.067*h,X]], [base,j===1?steel:lightC],cube);
      s.box(X,h*1.303,.372*d,.041*w,.015*h,.024*d,gun);
    }
    s.box(k*w*.235,h*.89,d*.484,.104*w,.135*h,.046*d,dark);
    s.box(k*w*.235,h*.877,d*.508,.061*w,.044*h,.013*d,trim);
    s.box(k*w*.098,h*.84,d*.496,w*.166,h*.046,.045,steel);
    s.box(k*w*.45,h*1.18,-d*.27,.095*w,.38*h,.35*d,base);
    s.box(k*w*.452,h*1.39,-d*.27,.086*w,.043,.33*d,lightC);
  }
  let y=h*1.318;
  if(light||apc){
    s.body([[-.355*d,y+.28,w*.73,.66],[.12*d,y+.37,w*.72,.82],[.31*d,y+.22,w*.715,.46]],base);
    s.body([[.12*d,y+.52,w*.689,.43],[.27*d,y+.414,w*.67,.166]],glass,cube);
    for(let k of sides)for(let i=0;i<4;i++){
      s.box(k*w*.36,y+.468,d*(.08-i*.105),.085,.25,.078*d,glass);
    }
    s.box(0,y+.46,d*.2,.085,.232,.152*d,base);
    y+=.68;
  }
  const tw=w*(mb?.754:guard?.565:light||apc?.294:bot?.537:.48),th=mb?.94:bot?.57:.8;
  s.rod([0,y-.06,0],[0,y+.21,0],tw*.415,gun,12);
  s.deck([[y+.14,tw*.75,tw,-.13],[y+.34,tw,tw*1.22,-.13],[y+th+.17,tw*.72,tw*.89,-.22]],[moss,base]);
  if(mb||ifv||guard||tracked){
    const roof=y+th+.17;
    // Turret bustle, inset cooling channels, fire-control sight and raised corner sensors.
    s.body([[-tw*.65,y+th*.71,.84*tw,.51*th],[-tw*.45,y+th*.796,tw*.994,.7*th],[-tw*.305,y+th*.759,.81*tw,.63*th]],[gun,base]);
    for(let k of sides){
      const X=k*tw*.321;
      s.deck([[y+.292,tw*.313,tw*.44,tw*.371,X],[y+th*.688,tw*.358,tw*.478,tw*.355,X],[roof-.042,tw*.251,tw*.32,tw*.22,k*tw*.249]], [gun,lightC]);
      for(let i=0;i<3;i++){
        const cx=k*tw*(.195+i*.105);
        s.body([[tw*.228,roof-.058,.096*tw,.175*th,cx*.851],[tw*.451,roof-.239*th,.099*tw,.169*th,cx],[tw*(.635-i*.026),y+.653*th,.098*tw,.174*th,cx]], [i===1?lightC:base,i===2?gun:steel],cube);
      }
      s.box(k*.317*tw,y+th*.587,.59*tw,.193*tw,.118*th,.046*tw,ink);
      s.box(k*.31*tw,y+th*.593,.616*tw,.131*tw,.05*th,.013*tw,k<0?red:lens);
      s.body([[-.358*tw,roof+.015,.142*tw,.211*th,X],[-.154*tw,roof+.022,.141*tw,.261*th,X],[-.046*tw,roof-.005,.135*tw,.141*th,X]],[base,gun]);
      s.box(X,roof+.023,-.043*tw,.09*tw,.063*th,.018*tw,glass);
      for(let i=0;i<6;i++)s.box(k*tw*.24,roof+.009,tw*(-.38+i*.031),.132*tw,.029,.015*tw,dark);
    }
    s.deck([[roof,.171*tw,.282*tw,-.313*tw],[roof+.265,.158*tw,.232*tw,-.332*tw]],gun);
    s.box(0,roof+.2,-.206*tw,.112*tw,.063,.034,ice);
  }
  if(bot){
    // Twin lidar outriggers and roof beacon identify autonomous units.
    for(let k of sides){
      s.box(w*.342*k,y+.205,-d*.205,.121*w,.26,.19*d,gun);
      s.box(w*.342*k,y+.359,-d*.205,.113*w,.052,.165*d,trim);
      s.box(w*.342*k,y+.21,-d*.103,.077*w,.078,.04,lens);
      s.rod([w*.32*k,y+.24,-d*.29],[w*.34*k,y+.939,-d*.313],.021,steel,5);
    }
    s.rod([0,y+th+.165,-tw*.297],[0,y+th+.421,-tw*.297],.154,dark);
    s.rod([0,y+th+.32,-tw*.297],[0,y+th+.376,-tw*.297],.157,lens);
  }
  for(let k of sides){
    if(mb||ifv){
      for(let i=0;i<4;i++){
        let z=(i-1.75)*tw*.221;
        s.deck([[y+.32,tw*.144,tw*.21,z,k*tw*.453],[y+th+.147,tw*.124,tw*.177,z-.1,k*tw*.374]], i===1?moss:lightC);
      }
      for(let j=0;j<3;j++)s.rod([k*.34*tw,y+.38,j*.159],[k*.54*tw,y+.77,j*.159],.077,gun,6);
    }
    if(guard||tracked){
      let x=k*tw*.59;
      s.box(x,y+.78,0,.33*tw,.51*th,tw*.99,gun);
      s.box(x,y+.95,0,.37*tw,.22*th,tw*.88,base);
      for(let p of sides){
        let cx=x+p*.077*tw;
        s.rod([cx,y+.77,-.49*tw],[cx,y+.77,.57*tw],tw*.081,moss);
        s.rod([cx,y+.77,.57*tw],[cx,y+.77,.59*tw],tw*.062,red);
      }
    }
  }
  const z=tw*.395;
  s.box(0,y+.554,z,tw*.32,.518,.499,gun);
  if(!mini)for(let i of guard?sides:[0])cannon(s,i*.201,y+.58,z,mb?4.17:guard?2.8:bot?1.55:2,.036*tw+.044);
  s.rod([-.195*tw,y+th+.12,-.27],[-.195*tw,y+th+.285,-.27],tw*.156,lightC,10);
  s.box(.21*tw,y+th+.31,.012,.235*tw,.31,.41,gun);
  s.box(.21*tw,y+th+.328,.231,.18*tw,.132,.025,glass);
  s.box(.168*tw,y+th+.328,.249,.076*tw,.081,.023,red);
  s.box(.256*tw,y+th+.338,.249,.041*tw,.067,.023,lens);
  s.box(.21*tw,y+th+.488,.02,.246*tw,.067,.501,steel);
  s.rod([-.24*tw,y+th,-tw*.331],[-.286*tw,y+th+1.23,-tw*.449],.024,dark,5,.014);
  if(mb){
    s.box(-.49,y+th+.49,-.293,.245,.264,.616,dark);
    s.rod([-.49,y+th+.51,0],[-.49,y+th+.555,.976],.046,gun);
    s.box(-.773,y+th+.475,-.2,.296,.235,.41,moss);
  }
}

function rotor(s,r,n,axis='y'){
  const transform=([x,y,z])=>axis==='x'?[y,x,z]:axis==='z'?[x,z,y]:[x,y,z];
  for(let i=0;i<n;i++){
    let a=i*2*pi/n;
    function blade(from,to,C){
      const face=(h)=>[[from,-.021],[to,-.016],[to,.021],[from,.019]].map(([v,w])=>
        transform([r*(v*Math.cos(a)-w*Math.sin(a)),h,r*(v*Math.sin(a)+w*Math.cos(a))]));
      s.shell([face(-.005*r),face(.006*r)],C);
    }
    blade(.032,.927,gun);blade(.927,1,gold);
  }
}
function heli(s,id,moving){
  let heavy=id==='heli-transport', scout=id==='heli-scout', w=heavy?2.65:scout?1.86:1.72, hull=heavy?olive:scout?0x788895:0x35424e;
  // Faceted cockpit and a rising tail boom.
  s.body([[-3,.35,w*.53,1.2],[-1,.15,w,heavy?2.5:2.1],[1,0,w,heavy?2.4:1.95],[2.56,-.304,.84*w,1.27],[3.36,-.47,.51*w,.608],[3.6,-.56,.28*w,.34]], [hull,hull,hull,steel,gun]);
  s.body([[.05,.65,.91*w,1.15],[1.05,.584,w*.967,1.16],[2.32,.32,w*.832,.844],[3.132,-.059,w*.667,.399]],[glass,glass,0x356178]);
  for(const k of sides){
    const x=k*w;
    s.rod([.3*x,1,.42],[x*.407,.736,1.993],.05,hull,5);
    s.rod([.41*x,.74,1.984],[.324*x,.092,3.138],.061,hull,5);
    s.rod([x*.31,1.079,1],[x*.486,.097,1.024],.06,gun,5);
    s.rod([x*.467,.099,1.001],[x*.31,-.12,3.132],.068,hull,5);
    s.rod([x*.303,1.018,.961],[x*.302,.7,2.056],.027,ice,4);
    if(heavy)for(let i=0;i<3;i++)s.box(k*w*.49,.38,-i*.683,.1,.615,.49,glass);
    s.rod([x*.492,.805,.361],[x*.51,.92,-1.963],.383,hull,9,.441);
    s.rod([x*.492,.805,.355],[x*.492,.805,.453],.304,ink,9);
    s.rod([x*.492,.805,.462],[x*.492,.805,.484],.127,steel,8);
    s.rod([x*.51,.92,-1.96],[x*.51,1.04,-2.373],.264,gun,8);
    // Side cheeks, clipped intakes and canopy ribs.
    s.body([[-1.75,.59,.642,.742,x*.524],[-.84,.73,.87,.98,x*.505],[.362,.772,.814,.724,x*.491],[.613,.688,.718,.496,x*.479]],[gun,hull,steel]);
    s.box(.48*x,.683,.628,.515,.323,.044,ink);
    for(let i=0;i<4;i++)s.box(.48*x,.571+i*.076,.657,.512,.018,.031,steel);
    s.body([[-1.676,-.349,.642,.727,x*.54],[.622,-.286,.771,.646,x*.512],[1.688,-.29,.61,.557,x*.493],[2.914,-.472,.226,.251,x*.33]],[gun,hull,steel]);
    s.rod([x*.406,.785,1.98],[x*.374,-.056,2.126],.037,gun,5);
    s.rod([x*.235,1.152,.991],[x*.267,.766,2.265],.023,ice,4);
    s.rod([x*.29,.773,2.261],[x*.236,.147,3.103],.018,rim,4);
    s.box(x*.345,-.428,2.945,.154,.078,.06,k<0?red:lens);
    for(let i=0;i<5;i++)s.box(.713*x,-.18,.652-i*.131,.035,.13,.082,gun);
    const span=heavy?1.72:scout?2.162:3.48;
    s.panel([[x*.27,-.069,-.67],[k*span,-.31,-1.016],[k*span,-.31,-.463],[x*.27,-.066,.47]],.145,hull);
    if(!heavy){
      for(let v of scout?[.859]:[.468,.78,.94]){
        const X=k*span*v;
        s.rod([X,-.443,-1.264],[X,-.443,.393],.21,gun,9);
        s.rod([X,-.443,.394],[X,-.443,.5],.204,steel,9);
        s.rod([X,-.443,.5],[X,-.443,.51],.148,ink,9);
        if(v>.7){
          s.rod([X,-.443,.514],[X,-.443,.773],.151,white,8,.031);
          s.rod([X,-.443,.776],[X,-.443,.848],.037,red,5,.012);
          s.box(X,-.443,-1.064,.69,.047,.334,steel);
        } else for(let p of sides)for(let q of sides)s.box(X+.08*p,-.443+.08*q,.517,.07,.07,.04,edge);
      }
    }
    s.box(k*span,-.214,-.764,.115,.187,.54,red);
    s.rod([.31*x,-.543,.7],[.628*x,-1.49,.08],.073,steel,6);
    s.rod([.52*x,-1.433,.08],[.705*x,-1.433,.08],.277,rubber,9);
    s.rod([.7*x,-1.433,.08],[.715*x,-1.433,.08],.14,rim,8);
  }
  s.rod([0,1.073,.839],[0,.572,2.324],.045,hull,6);
  s.rod([0,.596,2.272],[0,.042,3.145],.048,gun,5);
  s.rod([0,-.76,2.534],[0,-1.161,2.535],.337,gun,8);
  s.box(0,-1.005,2.84,.402,.225,.123,ink);
  s.rod([-.06,-1.001,2.899],[-.06,-1.001,2.936],.092,lens,9);
  s.box(.104,-1.025,2.919,.081,.071,.045,red);
  s.body([[3.132,-.467,.744,.48],[3.688,-.521,.532,.28],[3.844,-.534,.278,.158]],[hull,gun]);
  s.box(0,-.525,3.854,.18,.051,.04,beam);
  if(!heavy){
    s.rod([0,2.096,0],[0,2.425,0],.103,gun);
    s.deck([[2.307,.631,.66],[2.402,1.105,1.09],[2.593,.995,.969],[2.697,.712,.72]],[steel,dark,hull]);
    s.box(0,2.496,.518,.41,.052,.038,ice);
  }
  if(!heavy)cannon(s,0,-1.177,2.3,1.699,.078);
  s.body([[-6.994,1.31,.258,.419],[-2,.451,1.04,1.114]],hull);
  s.body([[-7.089,1.87,.167,2.29],[-6.491,1.83,.153,2.159],[-5.864,1.14,.211,.404]],hull,cube);
  s.box(0,2.956,-6.815,.174,.22,.671,red);
  s.box(0,1.12,-5.718,3,.112,.516,hull);
  s.rod([0,1.006,0],[0,2.041,0],.148,gun);
  s.rod([0,1.76,0],[0,1.961,0],.392,steel);
  s.rod([0,2.004,0],[0,2.157,0],.255,hull);
  moving([0,1.91,0],'y',21,b=>rotor(b,scout?5.57:6.72,scout?3:5));
  moving([.155,1.915,-6.834],'x',39,b=>rotor(b,1.169,4,'x'));
}
function drone(s,id,moving){
  const small=id==='drone-fpv',r=small?.83:1.041,c=small?0x303738:0x809399;
  s.body([[-.602,.026,.5,.378],[0,.007,.88,.518],[.84,-.15,.542,.29]],c);
  for(let i of sides)for(let j of sides){
    let x=i*r,z=j*r*.757;
    s.rod([0,0,0],[x,.033,z],.087,gun,5);
    s.rod([i*.269,.134,j*.085],[x,.033,z],.046,steel,5);
    s.rod([x,-.1,z],[x,-.062,z],.139,i<0?red:lens,6);
    s.box(i*.387,.024,j*.191,.143,.137,.316,steel);
    s.rod([x,-.073,z],[x,.159,z],.153,c);
    s.rod([x,.082,z],[x,.119,z],.158,red);
    moving([x,.159,z],'y',i*j*43,b=>rotor(b,.675,3));
    if(!small){
      s.rod([i*.299,-.115,j*.31],[i*.627,-.636,j*.454],.042,steel);
      s.box(i*.62,-.656,0,.075,.093,.99,dark);
    }
  }
  s.box(0,.221,.041,.394,.221,.657,dark);s.box(0,.341,0,.431,.094,.231,red);
  s.rod([0,-.254,.588],[0,-.254,.94],.212,ink);
  s.rod([0,-.254,.948],[0,-.254,.97],.152,red);
}
function plane(s,id,moving){
  const delta=id==='drone-delta', wing=id==='drone-wing',fighter=id==='jet-fighter',isJet=!delta&&!wing;
  const L=delta?2.052:wing?2.773:fighter?5.6:5.133,
    W=delta?2.56:wing?5.104:fighter?4.1:5.338,
    C=delta?0x667681:wing?naval:fighter?0x6d8192:0x46596c;
  const a=isJet?1:delta?.4:.58;
  s.body([[-L*.89,0,a*1.13,a],[-L*.209,0,a*1.6,a*1.423],[L*.459,.075,a*1.25,a*1.235],[L*.929,.03,.443*a,.621*a],[L,.029,.136*a,.167*a]], [gun,C,C,dark]);
  if(isJet){
    s.body([[.096*L,.59,1,.693],[.35*L,.748,1.145,.882],[.562*L,.706,.808,.469],[.699*L,.444,.436,.137]],[glass,0x21424b,ice]);
  }
  for(const k of sides){
    let x=W*k;
    let edge=delta?-.703:wing?-.51:fighter?-.442:-.128;
    let back=delta?-.793:wing?-.697:fighter?-.69:-.414;
    const top=delta?.825:wing?.412:fighter?.517:.308;
    s.panel([[0,-.092,L*top],[x,.063,L*edge],[x,.053,L*back],[0,-.096,L*(delta?-.793:-.641)]],a*.207,C);
    const point=(p,v)=>[x*p,.14*a+.153*p,L*(top+(edge-top)*p+v)];
    s.panel([point(.83,0),point(.91,0),point(.91,-.113),point(.83,-.121)],.033,red);
    // Flush access hatches, contrasting wing roots and leading edges.
    const underside=(p,v)=>[x*p,-.112+.153*p,L*(top+(edge-top)*p+v)];
    for(let side of [point,underside]){
      const stripe=(start,end,v,depth,color)=>s.panel([side(start,v),side(end,v),side(end,v-depth),side(start,v-depth)],.019,color);
      stripe(.132,.815,-.014,.035,rim);
      stripe(.175,.352,-.175,.217,steel);
      stripe(.366,.479,-.201,.087,gun);
      stripe(.57,.611,-.105,.212,trim);
      stripe(.627,.731,-.019,.138,gun);
      stripe(.77,.828,-.062,.055,white);
      stripe(.946,.989,-.011,.036,k<0?red:lens);
    }
    if(delta){
      s.body([[-L*.712,.021,.164,.22,x*.153],[L*.282,.051,.228,.235,x*.136],[L*.51,.037,.039,.113,x*.097]],gun);
      s.rod([x*.167,.016,-L*.677],[x*.167,.018,-L*.887],.093,dark,6);
      s.rod([x*.167,.018,-L*.887],[x*.167,.018,-L*.897],.061,trim,6);
      s.box(x,.314,-L*.799,.119,.093,.118,k<0?red:lens);
      s.body([[-L*.84,.253,.078,.787,x],[-L*.739,.22,.107,.794,x],[-L*.55,.044,.064,.125,x]],C,cube);
    }else{
      const tx=k*(isJet?.637:.306);
      const p=[[tx,.01,-.427*L],[tx*1.78,a*1.893,-.856*L],[tx*1.93,a*1.865,-.974*L],[tx,.027,-.91*L]];
      s.shell([p,p.map(([x,y,z])=>[x+k*.122,y,z])],C);
      s.panel([[0,-.1,-L*.436],[x*.59,.069,-L*.842],[x*.58,.085,-L*.95],[0,-.096,-L*.806]],.139,C);
      if(isJet){
        s.body([[-L*.939,0,.836,.81,tx],[-L*.326,-.051,1.28,1.18,tx],[L*.22,-.141,.907,.788,tx]], [steel,C]);
        s.body([[-.418*L,-.086,1.051,.797,tx*1.558],[.025*L,-.098,.97,.882,tx*1.497],[.271*L,-.148,.66,.548,tx*1.378]],[gun,C]);
        s.box(tx*1.378,-.164,.273*L,.544,.328,.05,ink);
        s.rod([.315*k,1.094,L*.347],[.198*k,.501,L*.684],.03,ice,4);
        s.rod([tx,-.125,L*.204],[tx,-.125,L*.239],.388,ink,8);
        s.rod([tx,0,-L*.911],[tx,0,-L],.363,gun,8);
        s.rod([tx,0,-L],[tx,0,-L-.01],.233,gold,8);
        for(let v of [.515,.742]){
          s.rod([x*v,-.176,-L*.426],[x*v,-.176,L*(.387-.613*v)],.119,white);
          s.rod([x*v,-.176,L*(.387-.613*v)],[x*v,-.176,L*(.387-.613*v)+.28],.121,red,6,.016);
        }
      }
    }
  }
  if(!isJet)moving([0,0,-L*.914],'z',32,b=>rotor(b,.91,3,'z'));
}

function boat(s,id){
  const landing=id==='naval-landing',usv=id==='naval-usv';
  const w=landing?6.84:usv?3.065:5.52, l=landing?6.21:usv?2.995:5.7,
   h=usv?.86:1.58, deckC=landing?0x52606a:0x576b7d;
  // Broad armored deck, beveled bow, shallow black waterline.
  const bow=landing?.981:.157;
  s.body([[-l,h*.488,w*.89,h*.93],[-l*.58,h*.503,w,h],[l*.44,h*.508,w,h],[l,h*.82,w*bow,h*.655]],[gun,naval,deckC]);
  s.body([[-l*.998,h*.28,w*.956,h*.278],[-l*.58,h*.292,w*1.015,h*.275],[l*.415,h*.309,w*1.021,h*.271],[l*.993,h*.638,w*bow*1.034,h*.29]],dark,cube);
  s.box(0,h*.964,-l*.153,w*.912,.25,l*1.38,steel);
  for(let k of sides){
    for(let j=0;j<5;j++){
      s.box(k*w*.486,h*.69,l*(.352-j*.231),.041*w,.392*h,.216*l,j===3?steel:gun);
      s.box(k*w*.513,h*.72,l*(.352-j*.231),.018*w,.046*h,.146*l,j===1?gold:rim);
    }
    s.box(k*w*.456,h*1.097,-.079*l,w*.077,.461,1.643*l,deckC);
    s.box(k*w*.461,h*1.243,.49*l,w*.079,.192,.29*l,red);
    if(!usv)for(let i=0;i<6;i++){
      let z=(-.772+i*.233)*l;
      s.rod([k*w*.44,h,z],[k*w*.44,h+.76,z],.034,rim,4);
    }
    if(!usv)s.box(k*w*.44,h+.747,-l*.189,.081,.065,l*1.18,rim);
    if(landing)s.box(k*w*.428,h*1.199,.755*l,w*.116,.921,.451*l,deckC);
  }
  if(usv){
    s.deck([[h,.75*w,l,-.39],[h+.445,.43*w,.62*l,-.412]],dark);
    s.box(0,h+.394,.515,1.022,.151,.285,red);
    s.rod([.417,h,-1],[.424,h+1.036,-1],.047,gun,5);
  }else{
    let z=-l*(landing?.642:.227);
    s.deck([[h,w*.641,l*.64,z],[h+1.163,w*.516,l*.5,z],[h+1.786,w*.61,l*.569,z]],[deckC,glass]);
    s.box(0,h+1.88,z,.608*w,.283,l*.53,naval);
    for(let k of [-1,-.5,0,.5,1]){
      s.rod([k*w*.195,h+1.014,z+l*.24],[k*w*.204,h+1.836,z+l*.297],.058,naval,4);
    }
    s.deck([[h+1.992,w*.378,l*.361,z],[h+2.635,w*.283,l*.246,z],[h+3.037,w*.179,l*.185,z]],[gun,naval]);
    s.box(0,h+2.432,z+.153*l,.182*w,.193,.122,glass);
    for(let k of sides){
      s.box(k*w*.24,h+2.032,z,.425,.174,.859,steel);
      s.box(k*w*.24,h+2.061,z+.461,.207,.102,.07,k<0?red:lens);
      s.rod([k*w*.22,h+2.09,z],[k*w*.252,h+3.484,z-.199],.028,dark,5);
    }
    s.rod([0,h+1.911,z],[0,h+3.847,z],.112,steel,6,.076);
    s.box(0,h+3.316,z,2.641,.112,.172,steel);
    s.box(0,h+3.881,z,.348,.194,.266,red);
    if(landing){
      s.box(0,h*.823,l*.988,w*.76,1.651,.273,steel);
      for(let i=-2;i<=2;i++)s.box(i*w*.14,h*.814,l*1.018,.16,1.69,.151,rim);
      for(let k of sides)s.box(k*1.337,h+.545,l*.035,2.466,1.031,4.712,olive);
    }else{
      s.rod([0,h,l*.459],[0,h+.674,l*.459],.937,deckC);
      s.deck([[h+.671,2,2,l*.459],[h+1.502,1.514,1.416,l*.415]],naval);
      cannon(s,0,h+1.101,l*.49,2.493,.109);
    }
  }
}
function dog(s,moving){
  s.body([[-1.292,1.351,.839,.561],[-.676,1.334,1.15,.8],[.718,1.335,1.146,.757],[1.3,1.413,.995,.523]],olive);
  s.box(0,1.581,1.207,.858,.408,.692,gun);
  s.box(0,1.623,1.568,.735,.191,.08,ink);
  for(let k of sides){
    s.rod([k*.217,1.628,1.607],[k*.217,1.628,1.646],.071,k<0?red:lens,6);
    for(let j=0;j<4;j++)s.box(k*.572,1.411,.461-.29*j,.071,.404,.207,j===1?trim:steel);
  }
  s.box(0,1.831,-.16,.861,.276,1.041,dark);
  s.box(.05,2.064,.079,.442,.315,.861,steel);
  cannon(s,0,2.05,.232,1.131,.084);
  s.rod([-.285,1.591,-.91],[-.315,2.362,-1.122],.036,gun,4);
  for(const i of sides)for(const j of sides){
    const x=.536*i, z=j*.824;
    s.rod([x*.85,1.286,z],[x*1.274,1.286,z],.257,steel,7);
    moving([x*1.27,1.274,z],'walk',i*j,b=>{
      b.rod([0,0,0],[i*.165,-.54,.343*j],.194,sage,6,.119);
      b.rod([i*.055,-.54,.343*j],[i*.28,-.54,.343*j],.178,dark,8);
      b.rod([i*.165,-.543,.343*j],[i*.182,-1.2,-j*.055],.119,gun,6,.074);
      b.box(i*.183,-1.206,-j*.055,.181,.14,.291,rubber);
    });
  }
}
function person(s,id,moving){
  const tank=id==='inf-heavy',jump=id==='inf-airdrop',C=jump?naval:tank?0x414d4a:olive;
  s.deck([[.947,.473,.343],[1.381,.545,.483],[1.87,tank?.962:.844,.501],[2.022,.689,.421]],C);
  s.box(0,1.699,.191,tank?.732:.579,.584,.211,moss);
  s.box(0,1.341,.001,.653,.155,.531,gun);
  s.box(0,1.683,-.31,.641,.811,jump?.528:.268,gun);
  for(let i=-1;i<=1;i++)s.box(i*.193,1.487,.324,.16,.231,.109,sage);
  s.rod([0,1.927,0],[0,2.394,.098],.218,dark);
  s.deck([[2.284,.623,.65,.094],[2.503,.573,.582,.025],[2.608,.397,.431,.031]],C);
  s.box(0,2.293,.322,.421,.117,.141,ink);
  s.box(0,2.294,.401,.34,.071,.035,ice);
  s.box(0,2.294,.424,.281,.022,.016,lens);
  s.box(0,2.437,.361,.173,.122,.165,dark);
  s.box(0,2.429,.451,.079,.047,.023,red);
  s.box(0,1.855,.321,.319,.184,.055,gun);
  s.box(.041,1.883,.359,.179,.035,.019,trim);
  for(let k of sides){
    s.box(k*.265,2.292,.037,.115,.253,.247,steel);
    s.box(k*.503,1.953,.107,.079,.091,.221,trim);
    s.box(k*.325,1.394,.042,.161,.241,.243,dark);
  }
  s.rod([-.232,1.784,-.309],[-.237,2.356,-.389],.017,ink,4);
  s.box(.145,1.984,.571,.133,.141,.172,gun);
  s.box(.145,1.984,.668,.077,.072,.027,lens);
  for(let i of sides){
    const a=[i*.397,1.919,0],b=[i*.401,1.607,.274],c=[.134,1.764,i<0?.884:.489];
    s.rod(a,b,tank?.187:.156,C,6);
    s.rod(b,c,.131,dark,6);
    s.box(i*.402,1.91,.051,tank?.371:.281,.311,.41,tank?sage:C);
    moving([i*.195,1.124,.01],'walk',i,v=>{
      v.rod([0,0,.016],[i*.044,-.522,.118],.166,C,7,.141);
      v.rod([i*.044,-.531,.118],[i*.056,-1.015,-.031],.153,moss,6,.106);
      v.box(i*.058,-1.009,.063,.239,.224,.45,rubber);
      v.box(i*.045,-.539,.194,.234,.212,.148,gun);
    });
  }
  s.box(.146,1.837,.495,.203,.176,.885,gun);
  s.box(.135,1.761,.533,.148,.427,.208,dark);
  s.rod([.148,1.83,.834],[.148,1.83,1.557],tank?.113:.061,ink);
  if(tank)s.box(-.334,1.95,-.253,.334,.995,.443,moss);
}
function build(id){
  let parts=[], body=new Surface();
  function moving(at,axis,speed,draw){
    let part=new Surface();draw(part);parts.push({at,axis,speed,g:part.bake()});
  }
  if(id.startsWith('armor-')||id==='ugv-tracked'||id==='ugv-wheeled'||id==='ugv-crawler')vehicle(body,id);
  else if(id==='ugv-dog')dog(body,moving);
  else if(id.startsWith('inf-'))person(body,id,moving);
  else if(id.startsWith('heli-'))heli(body,id,moving);
  else if(id==='drone-fpv'||id==='drone-quad')drone(body,id,moving);
  else if(id.startsWith('naval-'))boat(body,id);
  else plane(body,id,moving);
  return {base:body.bake(),parts};
}
export function model(id){
  if(!cache.has(id))cache.set(id,build(id));
  let {base,parts}=cache.get(id),group=new T.Group(),hull=new T.Mesh(base,enamel);
  group.name=id;
  group.add(hull);
  const moving=parts.map(p=>{
    const m=new T.Mesh(p.g,enamel);
    m.position.set(...p.at);group.add(m);return {...p,m};
  });
  group.userData.animate=t=>{
    for(let {m,axis,speed} of moving){
      if(axis==='walk'){
        m.rotation.x=Math.sin(t*8)*.427*speed;
        m.position.y=1.124+(id==='ugv-dog'?.15:0)+Math.max(0,Math.cos(t*8)*speed)*.102;
      } else m.rotation[axis]=t*speed;
    }
  };
  return group;
}

