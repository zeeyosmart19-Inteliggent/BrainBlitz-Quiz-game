"""Production start-up: reads the port itself, so it works even where $PORT isn't expanded by a shell."""
import os

import uvicorn

if __name__ == "__main__":
    port = os.environ.get("PORT", "")
    uvicorn.run("main:app", host="0.0.0.0", port=int(port) if port.isdigit() else 8000,
                workers=1,                      # live games are held in memory
                ws_max_size=4096, proxy_headers=True, forwarded_allow_ips="*")
