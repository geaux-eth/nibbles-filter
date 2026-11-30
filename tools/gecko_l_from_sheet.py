# One-off (30 Nov): the gecko kit's L mouth (faces/k6965b/m8) straight from GEAUX's sheet panel 2, lined up on 6965; run from the scratchpad

# the gecko kit's L mouth straight from GEAUX's sheet (panel 2), lined up on the kit Nibble's picture; only the changed
# mouth is taken (the app's builder cut it with a box: the mouth's left end stopped in a straight edge)
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
S=np.array(Image.open('sheets1/9ea335b4.png').convert('RGB'))
base=np.array(Image.open('f4wt/faces/6965/base.webp').convert('RGBA'))
src=base[...,:3]
r,g,b=[S[...,c].astype(int) for c in range(3)]; green=(g>150)&(g>r*1.4)&(g>b*1.4)
cols=(~green).sum(0)>3; runs=[];x=0
while x<S.shape[1]:
    if cols[x]:
        x0=x
        while x<S.shape[1] and cols[x]: x+=1
        if x-x0>80: runs.append((x0,x))
    x+=1
print(runs)
x0,x1=runs[1]; pan=S[:,max(0,x0-10):x1+10]
orb=cv2.ORB_create(6000); bf=cv2.BFMatcher(cv2.NORM_HAMMING,crossCheck=True)
k1,d1=orb.detectAndCompute(cv2.cvtColor(src,cv2.COLOR_RGB2GRAY),None); k2,d2=orb.detectAndCompute(cv2.cvtColor(pan,cv2.COLOR_RGB2GRAY),None)
m=bf.match(d2,d1); p2=np.float32([k2[q.queryIdx].pt for q in m]); p1=np.float32([k1[q.trainIdx].pt for q in m])
A,inl=cv2.estimateAffinePartial2D(p2,p1,ransacReprojThreshold=3); print('inliers',inl.sum())
W=cv2.warpAffine(pan,A,(1000,1000),flags=cv2.INTER_CUBIC,borderValue=(0,255,0)).astype(float)
d=np.abs(W-src).sum(-1)>70
win=np.zeros_like(d); win[540:800,380:830]=True
Wg=(W[...,1]>150)&(W[...,1]>W[...,0]*1.4)&(W[...,1]>W[...,2]*1.4); d&=win&~Wg&(base[...,3]>200); d=ndimage.binary_opening(d,iterations=2)
lab,n=ndimage.label(d); sz=ndimage.sum(np.ones_like(lab),lab,range(1,n+1)); mk=lab==(np.argmax(sz)+1)
mk=ndimage.binary_fill_holes(ndimage.binary_closing(mk,iterations=4)); mk=ndimage.binary_dilation(mk,iterations=4)&~Wg&ndimage.binary_erosion(base[...,3]>200,iterations=22)
sp=(W[...,1]>W[...,0]+30)&(W[...,1]>W[...,2]+30); W[sp,1]=np.maximum(W[sp,0],W[sp,2])
a=ndimage.gaussian_filter(mk.astype(float),1.5)[...,None]
o=base.astype(float).copy(); o[...,:3]=W*a+src*(1-a)
Image.fromarray(o.clip(0,255).astype(np.uint8)).save('gk8.png'); Image.fromarray(o.clip(0,255).astype(np.uint8)).save('f4wt/faces/k6965b/m8.webp','WEBP',lossless=True)
ys,xs=np.where(mk); print('mask box',xs.min(),ys.min(),xs.max(),ys.max())
r=Image.new('RGB',(700,300),'white'); r.paste(Image.fromarray(o.clip(0,255).astype(np.uint8)).convert('RGB').crop((380,500,730,800)),(0,0)); r.paste(Image.open('fx/k6965n/m8.png').convert('RGB').crop((380,500,730,800)),(350,0)); r.resize((1400,600)).save('gk8v.png')
