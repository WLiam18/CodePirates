"""Push committed race changes to live streams on this API instance."""

import asyncio
import logging
from collections import defaultdict
from contextlib import contextmanager
from urllib.parse import urlsplit

from psycopg import AsyncConnection, Error


class RaceUpdates:
    def __init__(self):
        self.subscribers = defaultdict(set)

    @contextmanager
    def subscribe(self, code):
        queue = asyncio.Queue(maxsize=1)
        subscribers = self.subscribers[code]
        subscribers.add(queue)
        try:
            yield queue
        finally:
            subscribers.remove(queue)
            if not subscribers:
                del self.subscribers[code]

    def publish(self, code, revision, room=None):
        for queue in self.subscribers.get(code, ()):
            if queue.full():
                queued_revision, queued_room = queue.get_nowait()
                if queued_revision > revision or (queued_revision == revision and queued_room is not None):
                    queue.put_nowait((queued_revision, queued_room))
                    continue
            queue.put_nowait((revision, room))

    async def relay(self, database_url):
        # Supabase's transaction pooler can't retain a LISTEN subscription.
        if not database_url or urlsplit(database_url).port == 6543:
            return
        delay = 1
        while True:
            try:
                async with await AsyncConnection.connect(database_url, autocommit=True, connect_timeout=5) as connection:
                    await connection.execute("LISTEN proofloop_race_changes")
                    delay = 1
                    async for notice in connection.notifies():
                        code, _, revision = notice.payload.partition(":")
                        if revision.isdecimal():
                            self.publish(code, int(revision))
            except (Error, OSError):
                logging.getLogger(__name__).warning("Race change relay disconnected. Reconnecting.")
            await asyncio.sleep(delay)
            delay = min(delay * 2, 20)
