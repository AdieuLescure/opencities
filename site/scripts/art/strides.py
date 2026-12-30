"""Makes the walk, the trot and the run of people on foot from motion capture. Needs Python with numpy.

python3 -I site/scripts/art/strides.py figure.glb folder packages/opencities/src/engine/explore/strides-data.ts

figure.glb is an avatar with its bones, such as /avatars/a.glb from the running site. The folder holds 08_08.bvh (a walk), 35_18.bvh (a trot) and 16_46.bvh (a run)
from the motion capture database of Carnegie Mellon University, mocap.cs.cmu.edu, in Bruce Hahne's BVH version of 2010.
"""
import sys, json, struct, base64
import numpy as np
def load(p):
    t=open(p).read().split('MOTION'); names=[];par=[];off=[];ch=[];st=[];cur=-1
    for l in t[0].splitlines():
        w=l.split()
        if not w: continue
        if w[0] in('ROOT','JOINT'): names.append(w[1]);par.append(st[-1] if st else -1);off.append(None);ch.append([]);
        elif w[0]=='End': names.append(names[-1]+'_end' if False else 'end%d'%len(names));par.append(st[-1]);off.append(None);ch.append([])
        elif w[0]=='{': st.append(len(names)-1)
        elif w[0]=='}': st.pop()
        elif w[0]=='OFFSET': off[len(names)-1]=[float(v) for v in w[1:4]]
        elif w[0]=='CHANNELS': ch[len(names)-1]=w[2:]
    m=t[1].strip().splitlines(); dt=float(m[1].split()[2]); D=np.array([[float(v) for v in l.split()] for l in m[2:]])
    return names,par,np.array(off),ch,dt,D
def ax(a,deg):
    r=np.radians(deg);c,s=np.cos(r),np.sin(r);o=np.zeros_like(c);i=np.ones_like(c)
    M={'X':[[i,o,o],[o,c,-s],[o,s,c]],'Y':[[c,o,s],[o,i,o],[-s,o,c]],'Z':[[c,-s,o],[s,c,o],[o,o,i]]}[a]
    return np.moveaxis(np.array(M),2,0)
def fk(b):
    names,par,off,ch,dt,D=b; F=len(D);R=[];P=[];k=0
    for j,n in enumerate(names):
        L=np.tile(np.eye(3),(F,1,1));T=np.tile(off[j],(F,1))
        for c in ch[j]:
            v=D[:,k];k+=1
            if c[1:]=='position': T[:,'XYZ'.index(c[0])]=v+(0 if par[j]<0 else 0)
            else: L=L@ax(c[0],v)
        if par[j]<0: R.append(L);P.append(T)
        else: R.append(R[par[j]]@L);P.append(P[par[j]]+np.einsum('fij,j->fi',R[par[j]],off[j]))
    return np.array(R),np.array(P)
glb,src,out=sys.argv[1:4]; S=0.0254/0.45; N=32; M=16
# name: file, frames, stride length wanted [m]
PICK=json.loads(sys.argv[4]) if len(sys.argv)>4 else {'walk':['08_08',114,221,1.48],'trot':['35_18',24,116,2.45],'run':['16_46',13,94,3.6]}
b=open(glb,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
s=j['skins'][0]; a=j['accessors'][s['inverseBindMatrices']]; v=j['bufferViews'][a['bufferView']]
W=np.linalg.inv(np.frombuffer(B,'<f4',a['count']*16,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,4,4).transpose(0,2,1).astype(float))
name=[j['nodes'][k]['name'] for k in s['joints']]; pos={k:w[:3,3] for k,w in zip(name,W)}; rot={k:w[:3,:3]/np.linalg.norm(w[:3,0]) for k,w in zip(name,W)}
up={}
for nd in j['nodes']:
    for c in nd.get('children',[]): up[j['nodes'][c].get('name')]=nd.get('name')
MAP={'Hips':'Hips','Spine02':'LowerBack','Spine01':'Spine','Spine':'Spine1','neck':'Neck1','Head':'Head'}
for q in 'Left','Right': MAP.update({q+'Shoulder':q+'Shoulder',q+'Arm':q+'Arm',q+'ForeArm':q+'ForeArm',q+'Hand':q+'Hand'})
def turnto(u,w):
    u=u/np.linalg.norm(u);w=w/np.linalg.norm(w);x=np.cross(u,w);c=u@w;K=np.array([[0,-x[2],x[1]],[x[2],0,-x[0]],[-x[1],x[0],0]]);return np.eye(3)+K+K@K/(1+c)
CH={}
for q in 'Left','Right': CH.update({q+'Shoulder':q+'Arm',q+'Arm':q+'ForeArm',q+'ForeArm':q+'Hand'})
def quat(R):
    w=np.sqrt(np.maximum(0,1+R[...,0,0]+R[...,1,1]+R[...,2,2]))/2; x=np.sqrt(np.maximum(0,1+R[...,0,0]-R[...,1,1]-R[...,2,2]))/2; y=np.sqrt(np.maximum(0,1-R[...,0,0]+R[...,1,1]-R[...,2,2]))/2; z=np.sqrt(np.maximum(0,1-R[...,0,0]-R[...,1,1]+R[...,2,2]))/2
    q=np.stack([np.copysign(x,R[...,2,1]-R[...,1,2]),np.copysign(y,R[...,0,2]-R[...,2,0]),np.copysign(z,R[...,1,0]-R[...,0,1]),w],-1); q/=np.linalg.norm(q,axis=-1,keepdims=True)
    for i in range(1,len(q)):
        if q[i]@q[i-1]<0: q[i]*=-1
    return q
def qm(p,q): 
    x1,y1,z1,w1=np.moveaxis(p,-1,0);x2,y2,z2,w2=np.moveaxis(q,-1,0); return np.stack([w1*x2+x1*w2+y1*z2-z1*y2,w1*y2-x1*z2+y1*w2+z1*x2,w1*z2+x1*y2-y1*x2+z1*w2,w1*w2-x1*x2-y1*y2-z1*z2],-1)
def close(q):
    """Spreads what is missing at the end of the loop over the whole of it."""
    c=q[0]*[-1,-1,-1,1]; e=qm(c,q[-1]); e=e if e[3]>0 else -e; an=2*np.arccos(min(1,e[3])); ax_=e[:3]/max(1e-9,np.linalg.norm(e[:3])); t=np.linspace(0.5,-0.5,len(q))*an
    return qm(q,np.concatenate([ax_*np.sin(t/2)[:,None],np.cos(t/2)[:,None]],1))
def at(x,p):
    """Reads a loop of len(x)-1 frames at the phases p, from 0 to 1."""
    k=(np.asarray(p)%1)*(len(x)-1); i=np.floor(k).astype(int); f=(k-i).reshape(-1,*[1]*(x.ndim-1)); return x[i]*(1-f)+x[np.minimum(i+1,len(x)-1)]*f
TUNE={'walk':dict(head=9,fore=.55,hand=.25,arm=1,rise=.018,out=4,open=6),'trot':dict(head=6,fore=.85,hand=.3,arm=1,rise=.008,out=8,open=12),'run':dict(head=6,fore=.88,hand=.3,arm=1,rise=.01,out=8,open=13)}
def ease(q,k,t):
    """Brings the forearms and the hands closer to how the figure rests."""
    by=t['fore'] if k.endswith('ForeArm') else t['hand'] if k.endswith('Hand') else 1
    if by==1: return q
    r=quat((rot[up[k]].T@rot[k])[None])[0]; d=q@r; r=np.where(d[:,None]<0,-r,r); q=q*by+r*(1-by); return q/np.linalg.norm(q,axis=1,keepdims=True)
rest={k:pos[k]-pos[up[k]] for k in MAP if k!='Hips'}
res={}
for gait,(f,i0,i1,stride) in PICK.items():
    bv=load(f'{src}/{f}.bvh'); R,P=fk(bv); P=P*S; ix=bv[0].index; dt=bv[4]; d=P[ix('Hips')][i1]-P[ix('Hips')][i0]; an=-np.arctan2(d[0],d[2]); Y=ax('Y',np.array([np.degrees(an)]))[0]
    R=np.einsum('ij,bfjk->bfik',Y,R); P=np.einsum('ij,bfj->bfi',Y,P); V=np.hypot(d[0],d[2])/((i1-i0)*dt); T=(i1-i0)*dt; t=np.arange(i1-i0+1)/(i1-i0)
    leg=np.mean([np.linalg.norm(bv[2][ix(q+'Leg')])+np.linalg.norm(bv[2][ix(q+'Foot')]) for q in('Left','Right')])*S; mine=np.mean([np.linalg.norm(pos[q+'UpLeg']-pos[q+'Leg'])+np.linalg.norm(pos[q+'Leg']-pos[q+'Foot']) for q in('Left','Right')]); r=mine/leg
    H=P[ix('Hips')]; feet=[]
    for q in 'Left','Right':
        A=P[ix(q+'Foot')];To=P[ix(q+'ToeBase')]; vel=lambda X:np.linalg.norm(np.gradient(X[:,[0,2]],dt,axis=0),axis=1)
        w=slice(i0,i1); hA=A[w,1].min(); low=np.minimum(vel(A),vel(To))[w]<(0.42*V if gait=='walk' else 0.22*V+0.12)
        # The longest stretch, across the seam too.
        n_=len(low); best=(0,0); 
        for s0 in range(n_):
            if low[s0] and not low[s0-1]:
                L=0
                while L<n_ and low[(s0+L)%n_]: L+=1
                if L>best[0]: best=(L,s0)
        L,on=best; k=lambda X:np.concatenate([X[w],X[i0:i0+1]+(X[i1]-X[i0])])
        fd=To-A; el=np.degrees(np.unwrap(np.arctan2(fd[:,1],fd[:,2]))); el=el-360*np.round(np.median(el)/360); mid=[(on+int(L*u))%n_ for u in np.linspace(.35,.5,5)]; flat=np.median(el[w][mid]); yaw=np.degrees(np.arctan2(fd[:,0],fd[:,2]))
        lp=lambda X:np.concatenate([X[w],X[w][:1]])
        th=lp(el-flat); zr=lp(A[:,2]-H[:,2]); xr=lp(A[:,0]-H[:,0]); ay=lp(A[:,1])
        ont,offt=on/n_,(on+L)/n_; st=ont+(offt-ont)*np.linspace(0,1,M); sw=offt+(ont+1-offt)*np.linspace(0,1,M)
        world=at(zr,sw)+V*T*(sw-offt); prog=(world-world[0])/(world[-1]-world[0]); y=at(ay,sw); y=(y-np.linspace(y[0],y[-1],M))*r
        feet.append(dict(on=ont,duty=offt-ont,pitch=at(th,st),swing=at(th,sw),along=prog,lift=y,mid=np.mean(at(zr,st[5:9]))*r,z0=at(zr,st[:1])[0]*r,z1=at(zr,st[-1:])[0]*r,wide=abs(np.mean(at(xr,st)))*r,yaw=np.median(yaw[w][mid])*(1 if q=='Left' else -1),hA=np.median(ay[mid])))
    # Phase 0 is when the left foot comes down.
    shift=feet[0]['on']; ph=(np.arange(N+1)/N+shift)
    Rw={}; loc={}
    for k,m in MAP.items():
        A=np.eye(3)
        if k in CH: A=turnto(pos[CH[k]]-pos[k],bv[2][ix(MAP[CH[k]])])
        if k.endswith('Hand'): A=turnto(rot[k][:,1],np.array([1. if k[0]=='L' else -1.,0,0]))
        Rw[k]=np.einsum('fij,jk->fik',R[ix(m)][i0:i1+1],A@rot[k])
    # The one who walked bent the arms and looked at the floor more than most people do.
    Rw['Head']=np.einsum('ij,fjk->fik',ax('X',np.array([-TUNE[gait]['head']]))[0],Rw['Head'])
    # The figure is broad, so the arms swing a little further out, past the body.
    for q_,g_ in ('Left',1),('Right',-1):
        o=ax('Z',np.array([g_*TUNE[gait]['out']]))[0]; y_=ax('Y',np.array([g_*TUNE[gait]['open']]))[0]
        for k in 'Arm','ForeArm','Hand': Rw[q_+k]=np.einsum('ij,fjk->fik',(y_@o) if k!='Arm' else o,Rw[q_+k])
    for k in MAP: 
        q=quat(Rw[k] if k=='Hips' else np.einsum('fji,fjk->fik',Rw[up[k]],Rw[k])); q=ease(q,k,TUNE[gait]); q=close(q); q=at(np.concatenate([q[:-1],q[:1]*np.sign(q[:1]@q[-2])]),ph); loc[k]=q/np.linalg.norm(q,axis=1,keepdims=True)
    hj=(P[ix('LeftUpLeg')]+P[ix('RightUpLeg')])/2; hA=np.mean([x['hA'] for x in feet]); above=pos['Hips'][1]-(pos['LeftUpLeg'][1]+pos['RightUpLeg'][1])/2; ank=(pos['LeftFoot'][1]+pos['RightFoot'][1])/2
    hp=np.stack([H[:,0],(hj[:,1]-hA),H[:,2]],1)[i0:i1+1]*r; hp-=np.linspace(0,1,len(hp))[:,None]*(hp[-1]-hp[0]); hp[:,0]-=hp[:,0].mean(); hp[:,2]-=hp[:,2].mean(); hp[:,1]+=ank+above+TUNE[gait]['rise']
    hp=at(hp,ph)
    g={k:(np.array(feet[0][k])+np.array(feet[1][k]))/2 for k in('duty','pitch','swing','along','lift','mid','z0','z1','wide','yaw')}
    # Both ends meet: the swing starts as the foot leaves and ends as it lands.
    g['swing'][0]=g['pitch'][-1]; g['swing'][-1]=g['pitch'][0]
    # The figure has wide shoes, so its feet pass each other a little further apart. A walk always has a moment with both feet down, and a fast run hardly touches the ground.
    g['wide'],g['duty'],g['yaw']={'walk':(.085,.54,7),'trot':(.07,.27,5),'run':(.06,.2,4)}[gait]
    # At its higher speed the figure takes longer steps than its legs would at the recorded one, so it reaches less far behind.
    g['mid']=max(g['mid'],{'walk':-1,'trot':-.02,'run':-.02}[gait])
    print(gait,f,'V=%.2f T=%.2f r=%.2f duty=%.2f/%.2f on R=%.2f'%(V,T,r,feet[0]['duty'],feet[1]['duty'],(feet[1]['on']-shift)%1),'travel src*r=%.2f want=%.2f'%(g['z0']-g['z1'],stride*g['duty']),'mid %.3f wide %.3f yaw %.0f'%(g['mid'],g['wide'],g['yaw']),'hips y %.3f..%.3f (rest %.3f)'%(hp[:,1].min(),hp[:,1].max(),pos['Hips'][1]))
    print('  stance',g['pitch'].round(0).astype(int).tolist(),'\n  swing',g['swing'].round(0).astype(int).tolist(),'\n  along',g['along'].round(2).tolist(),'\n  lift',(g['lift']*100).round(1).tolist())
    res[gait]=dict(stride=stride,duty=float(g['duty']),mid=float(g['mid']),wide=float(g['wide']),yaw=float(g['yaw']),pitch=g['pitch'],swing=g['swing'],along=g['along'],lift=g['lift'],hips=hp,bones=loc)
names=list(MAP); blob=[]
for g in res.values(): blob+=[np.stack([g['bones'][k][:N] for k in names],1).reshape(-1)]
q=np.round(np.concatenate(blob)*32767).astype('<i2'); f3=lambda x:'['+','.join(('%.4f'%v).rstrip('0').rstrip('.') for v in np.ravel(x))+']'
with open(out,'w') as o:
    o.write('// Made by site/scripts/art/strides.py from motion capture, so do not edit it by hand. See BUILDING.md, "Real speeds on foot and at the wheel".\n// The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.\n')
    o.write(f'/** The bones that the recordings move, in the order of the turns in `TURNS`. The legs follow the feet instead. */\nexport const BONES = {json.dumps(names)};\nexport const FRAMES = {N};\n')
    o.write('export type Recorded = { /** Meters in two steps. */ stride: number; /** The share of the time that a foot is down. */ duty: number; /** How far ahead of the hips a foot is halfway through standing on it, how far to the side, both in meters, and how far it turns out, in radians. */ mid: number; wide: number; out: number; /** How far the toes point up, in radians, from when a foot lands until it leaves, and in the air. */ down: number[]; air: number[]; /** How far a foot in the air has come on its way, from 0 to 1, and how much higher the ankle is than on a straight line, in meters. */ along: number[]; lift: number[]; /** Where the hips are, in meters: left, up and ahead. */ hips: number[] };\n')
    o.write('export const RECORDED: Record<"walk" | "trot" | "run", Recorded> = {\n')
    for k,g in res.items(): o.write(f"  {k}: {{ stride: {g['stride']}, duty: {g['duty']:.3f}, mid: {g['mid']:.4f}, wide: {g['wide']:.4f}, out: {np.radians(g['yaw']):.4f}, down: {f3(np.radians(g['pitch']))}, air: {f3(np.radians(g['swing']))}, along: {f3(g['along'])}, lift: {f3(g['lift'])}, hips: {f3(g['hips'][:N])} }},\n")
    o.write('};\n/** Every turn of every bone in every frame of the walk, the trot and the run, as 16-bit numbers. */\nexport const TURNS = "'+base64.b64encode(q.tobytes()).decode()+'";\n')
