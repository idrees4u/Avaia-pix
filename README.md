# chatbot

## Description

light weight image generator built with cloudflare API.
you can generate many images without watermark if the request is send through Cloudflare, Pollination is provided as a fallback Incase cloudflare failed or unreachable 
unfortunately,any image generated with pollination will carry watermark


## Features

Enter a full description to generate an image 
the more detailed your description the more detailed the image

Use the slider to select a STYLE ranges from 3D,Realistic,Animated etc.
if Nothing is selected,the default is used

You can regenerate any image if the one generate doesn't fit the desired result.
by regenerating,the previous style is carry over,selecting another STYLE while regerating won't has any effect.
image generated can be downloaded,and they can be accessible later from the side bar


## Getting started

Open the project in PyBox and run `app.py`.

Dependencies are listed in `requirements.txt`:

```bash
pip install -r requirements.txt
```

## Author

Idrees
