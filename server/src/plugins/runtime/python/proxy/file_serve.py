from __future__ import annotations

import asyncio
import os
from contextlib import suppress
from typing import TypedDict

from _camera_ui_tools.camera_ui_rpc import CloseHandler, RPCClient, RPCMethod
from plugins.runtime.python.namespaces import NamespaceManager

MAX_CHUNK_BYTES = 1024 * 1024


class FileServeStat(TypedDict):
    exists: bool
    size: int


class PluginFileServer:
    def __init__(self, proxy: RPCClient, plugin_id: str) -> None:
        self.__proxy = proxy
        self.__plugin_id = plugin_id
        self.__close_handler: CloseHandler | None = None
        self.__offered: set[str] = set()

    async def register(self) -> None:
        subject = NamespaceManager.plugin_file_serve_rpc(self.__plugin_id)
        self.__close_handler = await self.__proxy.register_handler(subject, self)

    async def close(self) -> None:
        if self.__close_handler:
            await self.__close_handler()
            self.__close_handler = None

    def offer(self, *paths: str | None) -> None:
        self.__offered.update(path for path in paths if path)

    @RPCMethod
    async def statFile(self, file_path: str) -> FileServeStat:
        if file_path not in self.__offered:
            return {"exists": False, "size": 0}
        try:
            if not os.path.isfile(file_path):
                return {"exists": False, "size": 0}
            return {"exists": True, "size": os.path.getsize(file_path)}
        except OSError:
            return {"exists": False, "size": 0}

    @RPCMethod
    async def readFileChunk(self, file_path: str, offset: int, length: int) -> bytes:
        self.__assert_offered(file_path)
        if not _is_count(offset) or not _is_count(length) or length > MAX_CHUNK_BYTES:
            raise ValueError("invalid chunk range")
        return await asyncio.to_thread(_read_chunk, file_path, offset, length)

    @RPCMethod
    async def deleteFile(self, file_path: str) -> None:
        self.__assert_offered(file_path)
        self.__offered.discard(file_path)
        with suppress(OSError):
            os.remove(file_path)

    def __assert_offered(self, file_path: str) -> None:
        if file_path not in self.__offered:
            raise PermissionError("this file was not offered for download")


def _is_count(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _read_chunk(file_path: str, offset: int, length: int) -> bytes:
    with open(file_path, "rb") as f:
        f.seek(offset)
        return f.read(length)
