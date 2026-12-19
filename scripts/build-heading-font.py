from math import hypot
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from pathlib import Path

# Original angular display lettering, drawn from geometric primitives.
# Coordinate system: cap height 700, baseline 0, unit grid 1000.
glyphs={}; metrics={}; cmap={}
def make(name, width, strokes=(), triangles=()):
    p=TTGlyphPen(None)
    def polygon(points):
        # Consistent clockwise winding for overlapping stroke components.
        points=[(round(x),round(y)) for x,y in points]
        area=sum(x1*y2-x2*y1 for (x1,y1),(x2,y2) in zip(points,points[1:]+points[:1]))
        if area>0: points.reverse()
        p.moveTo(points[0])
        for xy in points[1:]: p.lineTo(xy)
        p.closePath()
    def stroke(points,t=60):
        pts=points
        for (x,y),(a,b) in zip(pts,pts[1:]):
            dx,dy=a-x,b-y; l=hypot(dx,dy)
            if not l: continue
            u,v=-dy*t/(2*l),dx*t/(2*l)
            polygon([(x+u,y+v),(a+u,b+v),(a-u,b-v),(x-u,y-v)])
        # Overlapping circular joints maintain continuous smooth corners.
        from math import cos,sin,pi
        for x,y in pts[1:-1]:
            polygon([(x+t/2*cos(i*pi/4),y+t/2*sin(i*pi/4)) for i in range(8)])
    for s in strokes:
        if isinstance(s,tuple): stroke(*s)
        else: stroke(s)
    for tri in triangles: polygon(tri)
    g=p.glyph(); glyphs[name]=g
    # fontTools expects left side bearing to match true xMin
    if g.numberOfContours: g.recalcBounds(None); lsb=g.xMin
    else: lsb=0
    metrics[name]=(width,lsb)

make('.notdef',600, [[(80,0),(80,700),(520,700),(520,0),(80,0)]])
make('space',310); cmap[32]='space'
# Large open geometric letterforms, with sparse triangular cut-ins.
data={
'A':(650,[[(72,0),(206,365)],[(280,700),(573,0)]], [[(232,245),(350,245),(291,384)]]),
'B':(650,[[(90,0),(90,700),(230,680),(385,610),(495,500),(370,389),(90,350)],[(90,350),(270,334),(440,260),(540,164),(430,63),(270,0),(90,0)]],[]),
'C':(655,[[(580,584),(390,700),(248,629),(120,499),(70,355),(135,202),(272,66),(390,0),(580,125)]], [[(193,350),(292,427),(292,270)]]),
'D':(660,[[(90,0),(90,700),(280,673),(475,585),(560,510),(560,188),(475,112),(280,27),(90,0)]],[]),
'E':(590,[[(512,700),(90,700),(90,0),(512,0)]], [[(202,268),(202,448),(364,358)]]),
'F':(590,[[(90,0),(90,700),(512,700)]], [[(202,268),(202,448),(364,358)]]),
'G':(680,[[(574,594),(390,700),(247,623),(105,478),(70,350),(135,192),(278,58),(390,0),(591,148)]], [[(343,260),(530,260),(445,174)]]),
'H':(660,[[(90,0),(90,700)],[(570,0),(570,700)],[(90,350),(570,350)]],[]),
'I':(340,[[(78,700),(262,700)],[(170,700),(170,0)],[(78,0),(262,0)]],[]),
'J':(540,[[(100,700),(450,700)],[(320,700),(320,30),(245,0),(140,57),(65,132)]], [[(213,130),(213,240),(133,175)]]),
'K':(665,[[(90,0),(90,700)],[(572,700),(90,350),(572,0)], ([(500,515),(316,350),(500,185),(500,515)],32)],[]),
'L':(560,[[(90,700),(90,0),(490,0)]], [[(175,85),(325,85),(175,242)]]),
'M':(820,[[(85,0),(85,700),(410,351),(735,700),(735,0)], ([(288,685),(532,685),(410,555),(288,685)],32)],[]),
'N':(680,[[(90,0),(90,700),(590,0),(590,700)]], [[(393,603),(520,603),(520,432)]]),
'O':(700,[[(350,700),(510,590),(627,430),(655,350),(610,250),(500,98),(350,0),(200,98),(90,250),(45,350),(73,430),(190,590),(350,700)], ([(350,518),(500,350),(350,182),(200,350),(350,518)],35)],[]),
'P':(600,[[(90,0),(90,700),(220,679),(380,610),(510,500),(412,390),(258,314),(90,284)]], [[(190,420),(190,584),(332,502)]]),
'Q':(700,[[(610,211),(650,350),(600,470),(474,616),(350,700),(196,596),(88,457),(45,350),(90,233),(206,89),(350,0),(470,77)]], [[(421,228),(635,55),(559,0)]]),
'R':(620,[[(90,0),(90,700),(220,679),(380,610),(510,500),(412,390),(258,314),(90,284)],[(240,307),(563,0)]], [[(190,420),(190,584),(332,502)]]),
'S':(590,[[(510,610),(322,700),(142,550),(92,480),(488,252),(442,168),(277,0),(78,90)]],[]),
'T':(620,[[(62,700),(558,700)],[(310,700),(310,0)]],[]),
'U':(660,[[(90,700),(90,205),(190,85),(330,0),(470,85),(570,205),(570,700)]], [[(215,176),(445,176),(330,83)]]),
'V':(690,[[(62,700),(345,0),(628,700)], ([(206,636),(484,636),(345,285),(206,636)],35)],[]),
'W':(900,[[(65,700),(250,0),(450,265),(650,0),(835,700)]], [[(400,84),(500,84),(450,154)]]),
'X':(660,[[(70,700),(590,0)],[(590,700),(70,0)]],[]),
'Y':(660,[[(65,700),(330,332),(595,700)],[(330,332),(330,0)]], [[(217,614),(443,614),(330,452)]]),
'Z':(620,[[(70,700),(548,700),(70,0),(550,0)]],[]),
}
for ch,(w,st,tr) in data.items():
    make(ch,w,st,tr); cmap[ord(ch)]=ch; cmap[ord(ch.lower())]=ch
make('hyphen',420,[[(70,335),(350,335)]]);cmap[45]='hyphen'
make('period',220,[],[[(80,0),(140,0),(140,60),(80,60)]]);cmap[46]='period'
make('middot',240,[],[[(90,310),(150,310),(150,370),(90,370)]]);cmap[183]='middot'
make('colon',220,[],[[(80,100),(140,100),(140,160),(80,160)],[(80,420),(140,420),(140,480),(80,480)]]);cmap[58]='colon'
make('apostrophe',220,[[(130,700),(86,515)]]);cmap[39]='apostrophe';cmap[8217]='apostrophe'
fb=FontBuilder(1000,isTTF=True);fb.setupGlyphOrder(list(glyphs));fb.setupCharacterMap(cmap);fb.setupGlyf(glyphs);fb.setupHorizontalMetrics(metrics);fb.setupHorizontalHeader(ascent=820,descent=-180);fb.setupNameTable({'familyName':'Channa Geometry','styleName':'Regular','uniqueFontIdentifier':'ChannaGeometry-Regular-v1','fullName':'Channa Geometry Regular','psName':'ChannaGeometry-Regular','version':'Version 1.000'});fb.setupOS2(sTypoAscender=820,sTypoDescender=-180,usWinAscent=850,usWinDescent=180,usWeightClass=400);fb.setupPost();fb.setupMaxp()
out=Path('dist/assets/channa-geometry.ttf');fb.save(out)
f=TTFont(out); print(f['name'].getDebugName(1),len(f.getBestCmap()),out.stat().st_size)
