"""Optional language for screenshots (for the manual): SHOT_LANG=en writes ui_en/, ui_team_en/ ... with the app in English."""
import os, json
LANG = os.environ.get('SHOT_LANG', '')
SFX = ('_' + LANG) if LANG else ''
LANGJS = ("try{localStorage.setItem('flock.lang', %s)}catch(e){}" % json.dumps(LANG)) if LANG else ''
