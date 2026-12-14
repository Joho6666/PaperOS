"""Planar weighted centroid and AHP using principal eigenvectors. JSON in, JSON out."""
import json
import math
import argparse

RI = [0,0,0,.58,.90,1.12,1.24,1.32,1.41,1.45,1.49]


def check(value,msg):
    if not value:
        raise ValueError(msg)


def number(v):
    check(type(v) in (float,int) and math.isfinite(v),'需要有限数值')
    return v


def ahp(matrix):
    n=len(matrix)
    check(1<=n<=10 and all(len(row)==n for row in matrix),'仅支持 1 到 10 阶方阵')
    for i,row in enumerate(matrix):
        for j,x in enumerate(row):
            check(number(x)>0 and abs(x*number(matrix[j][i])-1)<.001,'矩阵不满足正互反性，请保留足够精度')
    w=[1/n]*n
    for _ in range(1000):
        v=[sum(a*b for a,b in zip(row,w)) for row in matrix]
        lam=sum(v)
        nxt=[x/lam for x in v]
        if max(abs(a-b) for a,b in zip(w,nxt))<1e-12:
            break
        w=nxt
    else:
        raise ValueError('未收敛')
    ci=max(0,(lam-n)/(n-1)) if n>1 else 0
    cr=ci/RI[n] if n>2 else None
    return dict(weights=nxt,lambda_max=lam,CI=ci,RI=RI[n],CR=cr,consistent=cr is None or cr<.1)


def calculate(data):
    out={}
    if 'points' in data:
        check(data.get('coordinates')=='planar','请先投影为统一平面坐标')
        rows=[(number(x),number(y),number(q),number(c)) for x,y,q,c in data['points']]
        total=sum(q*c for x,y,q,c in rows)
        check(total>0 and all(q>=0 and c>0 for x,y,q,c in rows),'运量或费率无效')
        out['centroid']=[sum(r[k]*r[2]*r[3] for r in rows)/total for k in (0,1)]
    if 'matrix' in data:
        result=ahp(data['matrix'])
        out['criteria']=result
        if 'alternatives' in data:
            levels=[ahp(m) for m in data['alternatives']]
            w=result['weights']
            check(len(levels)==len(w) and len({len(r['weights']) for r in levels})==1,'方案矩阵个数或维度不一致')
            out['local']=levels
            if all(r['consistent'] for r in [result]+levels):
                out['scores']=[sum(a*b for a,b in zip(w,col)) for col in zip(*(r['weights'] for r in levels))]
    check(out,'请提供 points 或 matrix')
    return out


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('json_file')
    args=parser.parse_args()
    with open(args.json_file,encoding='utf8') as f:
        report=calculate(json.load(f))
    print(json.dumps(report,indent=2,allow_nan=False))
    raise SystemExit(int(not all(r['consistent'] for r in [report.get('criteria',{'consistent':True})]+report.get('local',[]))))
