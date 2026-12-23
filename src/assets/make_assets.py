"""Builds the two real photos the app carries (run once; the outputs are committed).
Source: 'AWPE Pigeon Lake 2020 DJI_0005.JPG', a drone photo of a white pelican colony shipped with
DeepForest (weecology/DeepForest, MIT licence). Bird positions in tutorial.json were placed by hand
on the head or body centre of every pelican in the crop and checked on an overlay."""
import json, sys
from PIL import Image
src = Image.open(sys.argv[1]).convert('RGB')
# guided example: a 478 x 380 crop, enlarged 2x so a pelican is about 50 px across
P = [(175,22),(217,10),(127,4),(335,6),(250,52),(306,50),(387,35),(407,50),(452,32),(42,80),(117,77),(182,102),(345,97),(260,125),(342,132),(425,120),(77,160),(112,152),(190,152),(460,160),(402,185),(147,200),(50,225),(132,227),(290,220),(355,232),(462,235),(87,260),(212,255),(247,270),(187,287),(350,280),(295,317),(227,340),(360,340),(300,357)]
x0, y0, x1, y1, k = 580, 150, 1058, 530, 2
src.crop((x0, y0, x1, y1)).resize(((x1 - x0) * k, (y1 - y0) * k), Image.LANCZOS).save('tutorial.jpg', quality=80, optimize=True)
json.dump({'pos': [[x * k, y * k] for x, y in P], 'birdR': 22, 'credit': 'DeepForest (weecology), MIT'}, open('tutorial.json', 'w'))
# home and first-run banner: the whole colony, wide
src.crop((0, 120, 1058, 620)).resize((1058, 500), Image.LANCZOS).save('hero.jpg', quality=72, optimize=True)
