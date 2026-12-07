# Pulls the page's inline <script> out into tools/inline.js (for syntax checks and shader extraction).
import re, os
here = os.path.dirname(os.path.abspath(__file__))
s = open(os.path.join(here, '..', 'send-return.html')).read()
open(os.path.join(here, 'inline.js'), 'w').write(re.search(r'<script>\n(.*)</script>', s, re.S).group(1))
