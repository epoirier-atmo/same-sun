import numpy as np, cv2, json
D='./data/'  # folder holding the four map files listed in README.md
PAPER=np.array([0xF4,0xF3,0xEE],np.float32)/255
def pig(h):
    c=np.array([int(h[i:i+2],16) for i in(1,3,5)],np.float32)/255
    return -np.log(np.clip(c/PAPER,.02,.995))
P=dict(ink=pig('#26334D'),deep=pig('#1F4E79'),cer=pig('#7FB2C4'),sap=pig('#6F8648'),och=pig('#C9A05A'),umb=pig('#7A5A48'),pay=pig('#2A3140'),ver=pig('#D9472B'),rose=pig('#D9A08C'))
def noise(h,w,s,seed):
    r=np.random.default_rng(seed); g=r.random((int(h/s)+4,int(w/s)+4),dtype=np.float32)
    H,W=int(g.shape[0]*s),int(g.shape[1]*s)
    n=cv2.resize(g,(W,H),interpolation=cv2.INTER_CUBIC); o=int(s); return n[o:o+h,o:o+w]
def fbm(h,w,s,o,seed):
    t=np.zeros((h,w),np.float32);a=1;n=0
    for i in range(o):
        if s<1.2:break
        t+=a*noise(h,w,s,seed*31+i);n+=a;a*=.55;s/=2.05
    t/=n; m,sd=t.mean(),t.std(); return np.clip(.5+(t-m)/(sd*4),0,1)
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def sdf(m):
    m=(m>.5).astype(np.uint8)
    return cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(1-m,cv2.DIST_L2,5)
_tex={}
def tex():
    if _tex:return _tex
    W,H=8192,4096; m=np.zeros((H,W),np.uint8)
    def draw(fn,v):
        for f in json.load(open(D+fn))['features']:
            g=f['geometry'];ps=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
            for p in ps:
                for k,r in enumerate(p):
                    a=np.array(r)[:,:2]
                    if v==0 and np.ptp(a[:,0])*np.ptp(a[:,1])<1.2:continue
                    q=np.stack([(a[:,0]+180)/360*W,(90-a[:,1])/180*H],1)
                    cv2.fillPoly(m,[np.round(q*16).astype(np.int32)],v if k==0 else 255-v,cv2.LINE_AA,4)
    draw('ne_50m_land.geojson',255);draw('ne_50m_lakes.geojson',0)
    _tex['land']=m
    _tex['sat']=cv2.cvtColor(cv2.GaussianBlur(cv2.imread(D+'2_no_clouds_4k.jpg'),(0,0),11),cv2.COLOR_BGR2RGB)
    _tex['elev']=cv2.GaussianBlur(cv2.imread(D+'elev_bump_4k.jpg',0),(0,0),1.5)
    return _tex
class Sheet:
    def __init__(s,w,h,seed=1):
        s.w,s.h,s.seed=w,h,seed; s.od=np.zeros((h,w,3),np.float32);s.op=np.zeros((h,w),np.float32)
        g=.45*fbm(h,w,4.6,2,seed+900)+.45*fbm(h,w,2.3,1,seed+901)+.10*fbm(h,w,26,2,seed+902)
        s.grain=np.clip((g-g.mean())/(g.std()*2.5),-1,1)
        s.yy,s.xx=np.mgrid[0:h,0:w].astype(np.float32)
    def warp(s,m,amp,sc,seed):
        dx=(fbm(s.h,s.w,sc,3,seed)-.5)*2*amp; dy=(fbm(s.h,s.w,sc,3,seed+1)-.5)*2*amp
        return cv2.remap(m,s.xx+dx,s.yy+dy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    def lay(s,dens,p,gran=.35):
        d=dens*(1+gran*s.grain); s.od+=np.clip(d,0,None)[...,None]*(P[p] if isinstance(p,str) else p)
    def shape(s,sd,dens,p,edge=.55,ew=3.5,soft=1.2,gran=.35):
        a=ss(-soft,soft,sd); e=edge*np.exp(-np.abs(sd-ew*.6)/ew)+.3*edge*np.exp(-np.clip(sd,0,None)/(ew*7))
        s.lay(a*dens*(.82+e),p,gran)
    def pencil(s,draw,op=.5,col='ink',blur=.6):
        L=np.zeros((s.h,s.w),np.uint8);draw(L);L=cv2.GaussianBlur(L,(0,0),blur).astype(np.float32)/255
        s.lay(L*op*np.clip(.75+.7*s.grain,0,1.5),col,0)
    def gouache(s,a): s.op=np.maximum(s.op,a*np.clip(1+.25*s.grain,0,1.2))
    def splat(s,cx,cy,r0,r1,n,cols,seed,sz=(1.5,9),dens=.7):
        r=np.random.default_rng(seed); 
        for p in cols:
            m=np.zeros((s.h,s.w),np.uint8)
            for _ in range(n):
                a=r.uniform(0,6.28);R=r0+(r1-r0)*r.random()**2.2;q=sz[0]+(sz[1]-sz[0])*r.random()**4
                cv2.ellipse(m,(int(cx+R*np.cos(a)),int(cy+R*np.sin(a))),(max(1,int(q)),max(1,int(q*r.uniform(.7,1)))),r.uniform(0,180),0,360,255,-1,cv2.LINE_AA)
            s.shape(sdf(m.astype(np.float32)/255),dens*np.ones((s.h,s.w),np.float32),p,.8,2,.9)
    def blot(s,x,y,r,p,dens=.6,seed=0,wob=.35):
        k=int(r*2.2);x0,y0,x1,y1=max(0,int(x-k)),max(0,int(y-k)),min(s.w,int(x+k)),min(s.h,int(y+k))
        yy,xx=s.yy[y0:y1,x0:x1]-y,s.xx[y0:y1,x0:x1]-x;h,w=yy.shape
        sd=r*(1+wob*2*(fbm(h,w,r*.7,3,seed)-.5))-np.hypot(xx,yy)
        a=ss(-1.2,1.2,sd);e=.7*np.exp(-np.abs(sd-2)/3)+.35*np.exp(-np.clip(sd,0,None)/(r*.35))
        d=a*dens*(.5+e+.4*fbm(h,w,r*.5,3,seed+3))*(1+.35*s.grain[y0:y1,x0:x1])
        s.od[y0:y1,x0:x1]+=d[...,None]*P[p]
    def out(s,fn=None,q=90):
        lit=1+.022*cv2.GaussianBlur(cv2.Sobel(s.grain,cv2.CV_32F,1,1,ksize=3),(0,0),.8)
        im=PAPER*np.exp(-s.od);a=np.clip(s.op,0,.94)[...,None];im=im*(1-a)+PAPER*np.exp(-P['ver']*1.12)*a;im=np.clip(im*lit[...,None],0,1); im=(im*255).astype(np.uint8)
        if fn: cv2.imwrite(fn,cv2.cvtColor(im,cv2.COLOR_RGB2BGR),[cv2.IMWRITE_WEBP_QUALITY if fn.endswith('webp') else cv2.IMWRITE_JPEG_QUALITY,q])
        return im
def fwd(lat,lon,la0,lo0,R,cx,cy):
    a,b,c=np.radians(lat),np.radians(np.asarray(lon)-lo0),np.radians(la0)
    x=np.cos(a)*np.sin(b);y=np.sin(a)*np.cos(c)-np.cos(a)*np.cos(b)*np.sin(c);z=np.sin(a)*np.sin(c)+np.cos(a)*np.cos(b)*np.cos(c)
    return cx+R*x,cy-R*y,z
def globe(S,cx,cy,R,la0,lo0,line=29.65,mirror=True,reveal=None,style='wash',lrange=None,blooms=(),seed=5,run=None):
    T=tex();h,w=S.h,S.w;k=R/750
    x=(S.xx-cx)/R;y=-(S.yy-cy)/R;r2=x*x+y*y;ins=r2<.9995;z=np.sqrt(np.clip(1-r2,0,1));c=np.radians(la0)
    lat=np.degrees(np.arcsin(np.clip(y*np.cos(c)+z*np.sin(c),-1,1)));lon=(lo0+np.degrees(np.arctan2(x,z*np.cos(c)-y*np.sin(c)))+540)%360-180
    def samp(t):
        H,W=t.shape[:2];return cv2.remap(t,((lon+180)/360*W).astype(np.float32)-.5,((90-lat)/180*H).astype(np.float32)-.5,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
    land=samp(T['land']).astype(np.float32)/255*ins
    ink=style=='ink';wet=style=='wet';night=style=='night'
    run=(1. if wet else 0.) if run is None else run
    disc=R-np.hypot(S.xx-cx,S.yy-cy)
    bleed=(fbm(h,w,300*k,3,seed+7)-.42)*(34+116*run)*k+(fbm(h,w,40*k,3,seed+8)-.5)*(9+17*run)*k
    dsd=disc+bleed
    dsd=np.where(disc>30*k,np.maximum(dsd,8),dsd)
    amp=(11 if wet else 3.5 if ink else 5)*k
    lw=S.warp(land,amp,55*k,seed+20);ls=sdf(lw)
    rv=np.ones((h,w),np.float32) if reveal is None else reveal(S,cx,cy,R)
    lx=.62*x-.0;light=np.clip((-.45*x+.5*y+.74*z),0,1)*ins+(~ins)*.45
    # ocean
    gap=(1.2+(fbm(h,w,38*k,2,seed+30)-.3)*9)*k*(1 if not wet else .5)
    res=ss(.60,.74,fbm(h,w,210*k,4,seed+33)+.22*light*ins-.04)*ins*(.9 if not ink else 1.1)
    res=np.clip(res,0,1);og=1-.88*res
    G=.17 if ink else .78 if wet else .60
    osd=np.minimum(dsd,-ls-gap)
    big=fbm(h,w,260*k,4,seed+31);mid=fbm(h,w,80*k,4,seed+32)
    off=np.clip(-ls,0,None)
    deep=ss(12*k,150*k,off+60*k*(mid-.5))
    dn=(.22+.62*big+.75*(1-light)**1.3)
    if night:dn=dn*1.25+.35
    S.shape(osd,rv*og*G*1.25*(.62*(1-.4*deep)+.35*big),'cer',.85,3*k,gran=.22)
    S.shape(osd,rv*og*G*deep*dn*.82,'deep',.5,3*k,gran=.38)
    for i,(t,s0) in enumerate([(.56,190),(.63,120),(.66,230)]):
        g=fbm(h,w,s0*k,4,seed+40+i);gs=(g-t)*s0*k*2.2
        S.shape(np.minimum(gs,osd-2*k),rv*og*(.09 if not wet else .17)*(.5+deep),'deep' if i!=1 else 'cer',1.1,2.2*k,.9,.5)
    # land pigments
    sat=samp(T['sat']).astype(np.float32)/255;r_,g_,b_=sat[...,0],sat[...,1],sat[...,2]
    br=sat.mean(2);snow=ss(.62,.8,br)*ss(.12,.03,r_-b_);dry=ss(.02,.17,r_-g_*.93)*ss(.25,.42,br);
    dry=np.clip(dry+.25*(mid-.5),0,1);gr=np.clip(1-dry,0,1)*(1-snow)
    el=samp(T['elev']).astype(np.float32)/255;eb=cv2.GaussianBlur(el,(0,0),3.2*k)
    gx=cv2.Sobel(eb,cv2.CV_32F,1,0);gy=cv2.Sobel(eb,cv2.CV_32F,0,1);hs=np.clip((gx+gy)*22/k**.0,0,1)*ins
    lsd=np.minimum(ls,dsd);m2=fbm(h,w,46*k,4,seed+50)
    LG=.26 if ink else .7
    warm=ss(.45,.8,fbm(h,w,120*k,3,seed+51))
    S.shape(lsd,rv*LG*dry*(1-snow)*(.35+.8*mid),'och',.8,3*k,gran=.2)
    S.shape(lsd,rv*LG*(1-snow)*warm*.5,'rose',.4,3*k,gran=.2)
    S.shape(lsd,rv*LG*gr*(.16+.85*m2)*(1-.55*warm),'sap',.95,3*k,gran=.28)
    S.shape(lsd,rv*LG*gr*.3*(big),'och',.2,3*k)
    S.shape(np.minimum((gr*m2-.42)*90*k,lsd-2*k),rv*LG*.26*np.ones_like(m2),'sap',.8,2.2*k,.9)
    S.shape(np.minimum((eb-.2+.12*(m2-.5))*160*k,lsd-2*k),rv*LG*(1-snow)*.19*np.ones_like(m2),'umb',.9,2.4*k,1,.5)
    S.lay(rv*ss(.13,.42,hs*1.9)*ss(0,4,lsd)*(1-snow)*(.36 if not wet else .28)*(.6 if ink else 1),'umb',.5)
    S.lay(rv*snow*.13*ss(0,4,lsd)*mid,'cer',.4)
    # shadow side
    sh=(.60-light)*R*.9+(mid-.5)*70*k
    S.shape(np.minimum(sh,dsd),rv*(.22 if not ink else .10)*ss(.1,.6,1-light)*np.ones_like(mid),'pay' if night else 'ink',.35,6*k,14*k,.45)
    # pencil
    pcs=[cv2.findContours((land>.5).astype(np.uint8),cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE)[0]]
    def coast(L): cv2.drawContours(L,[q for q in pcs[0] if len(q)>45*k],-1,255,max(1,round((2.1 if ink else 1.1)*k)),cv2.LINE_AA)
    S.pencil(lambda L:(coast(L),cv2.circle(L,(int(cx),int(cy)),int(R),0,3)),1.15 if ink else .42)
    def ring(L):
        for j,(dx,dy,dr) in enumerate([(0,0,0),(3,-2,3),(-3,2,-1)][:2 if not ink else 3]):cv2.ellipse(L,(int(cx+dx*k),int(cy+dy*k)),(int(R+dr*k),int(R+dr*k)),j*40-100,8*j,350-25*j,255,max(1,round(1.3*k)),cv2.LINE_AA)
    S.pencil(ring,.75 if ink else .5)
    def grat(L):
        def pl(la,lo):
            X,Y,Z=fwd(la,lo,la0,lo0,R,cx,cy);p=np.stack([X,Y],1)
            for i in range(len(p)-1):
                if Z[i]>0 and Z[i+1]>0:cv2.line(L,tuple(int(v*8) for v in p[i]),tuple(int(v*8) for v in p[i+1]),255,1,cv2.LINE_AA,3)
        for la in range(-60,90,15):lo=np.arange(-180,181,2.);pl(np.full_like(lo,la),lo)
        for lo in range(-180,180,15):la=np.arange(-85,86,2.);pl(la,np.full_like(la,lo))
    S.pencil(grat,.7 if ink else .3)
    # latitude strokes
    dpp=np.hypot(np.gradient(lat,axis=1),np.gradient(lat,axis=0))+1e-4
    rvf=rv if reveal is not None else 1
    def stroke(L0,wd,dens,dry_,seedn,a=None,b=None):
        t=(lat-L0)/dpp;u=((lon-lo0+540)%360)
        tn=noise(1024,2048,3,seedn);tn=cv2.resize(tn[:, :256],(2048,1024),interpolation=cv2.INTER_CUBIC)
        br_=cv2.remap(tn,(u/360*2047).astype(np.float32),np.clip(t/wd*42*k+512,0,1023).astype(np.float32),cv2.INTER_LINEAR)
        ww=wd*k*(.8+.5*(cv2.remap(tn,(u/360*2047).astype(np.float32),np.full_like(t,77),cv2.INTER_LINEAR)))
        sd=np.where(ins,ww-np.abs(t),-9)
        if a is not None:
            v=(u-180);sd=np.where((v>a)&(v<b+6*(br_-.5)),sd,-9)
        m=ss(dry_-.12,dry_+.12,br_+.22*S.grain+.12)
        S.gouache(rvf*ss(-.8,.9,sd)*m*min(1,dens)*(.86+.2*br_))
    if line is not None:
        stroke(line,5.4,1.15,.25,seed+70,*(lrange or (None,None)))
        if mirror:stroke(-line,3.0,.62,.52,seed+71)
    for i,(la,lo,r) in enumerate(blooms):
        X,Y,Z=fwd(la,lo,la0,lo0,R,cx,cy)
        if Z>0:
            S.blot(X,Y,r*k,'ver',.5,seed+i);q=r*.3*k*(1+.25*(fbm(h,w,8*k,2,seed+i)-.5));S.gouache(ss(-1,1,q-np.hypot(S.xx-X,S.yy-Y)))
