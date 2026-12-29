"""In-process real-time EventBus supporting SSE replay, deduplication, and subscribers."""

from __future__ import annotations

import asyncio
import json
import uuid
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, AsyncGenerator


@dataclass
class PlatformEvent:
    """A single real-time platform event with sequential ID for SSE replay."""

    id: int
    event_type: str
    payload: dict[str, Any]
    timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    dedup_key: str | None = None

    def to_sse(self) -> str:
        data = {
            "id": self.id,
            "type": self.event_type,
            "timestamp": self.timestamp,
            "payload": self.payload,
        }
        return f"id: {self.id}\nevent: {self.event_type}\ndata: {json.dumps(data, default=str)}\n\n"

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "type": self.event_type,
            "timestamp": self.timestamp,
            "payload": self.payload,
        }


class EventBus:
    """Thread/async-safe event bus with bounded history for missed-event recovery."""

    def __init__(self, history_size: int = 500) -> None:
        self._counter = 0
        self._history: deque[PlatformEvent] = deque(maxlen=history_size)
        self._recent_keys: deque[str] = deque(maxlen=500)
        self._subscribers: dict[str, asyncio.Queue[PlatformEvent]] = {}

    def publish(
        self,
        event_type: str,
        payload: dict[str, Any],
        dedup_key: str | None = None,
    ) -> PlatformEvent | None:
        """Publish an event to all active subscribers, skipping exact duplicates."""
        if dedup_key and dedup_key in self._recent_keys:
            return None
        if dedup_key:
            self._recent_keys.append(dedup_key)

        self._counter += 1
        evt = PlatformEvent(
            id=self._counter,
            event_type=event_type,
            payload=payload,
            dedup_key=dedup_key,
        )
        self._history.append(evt)
        for queue in list(self._subscribers.values()):
            try:
                queue.put_nowait(evt)
            except asyncio.QueueFull:
                pass
        return evt

    def get_since(self, last_event_id: int) -> list[PlatformEvent]:
        """Recover missed events after reconnect using Last-Event-ID."""
        return [e for e in self._history if e.id > last_event_id]

    def get_recent(self, limit: int = 50) -> list[dict[str, Any]]:
        """Return recent events as JSON-serializable dicts."""
        return [e.to_dict() for e in list(self._history)[-limit:]]

    async def subscribe(
        self, last_event_id: int | None = None
    ) -> AsyncGenerator[PlatformEvent, None]:
        """Yield missed events then stream live events until cancelled."""
        sub_id = str(uuid.uuid4())
        queue: asyncio.Queue[PlatformEvent] = asyncio.Queue(maxsize=200)
        self._subscribers[sub_id] = queue
        try:
            if last_event_id is not None:
                for missed in self.get_since(last_event_id):
                    yield missed
            while True:
                evt = await queue.get()
                yield evt
        finally:
            self._subscribers.pop(sub_id, None)


event_bus = EventBus()
