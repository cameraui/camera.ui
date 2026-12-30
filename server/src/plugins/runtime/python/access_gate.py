from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Mapping, Set
from typing import Any, Literal, cast

from _camera_ui_tools.camera_ui_common import LoggerService
from _camera_ui_tools.camera_ui_rpc import ErrorCode, RPCCaller, RPCException, caller
from _camera_ui_tools.camera_ui_sdk import (
    CAMERA_RIGHTS,
    SERVER_RIGHTS,
    AccessRight,
    CallerAccess,
    CameraRight,
    MethodAccess,
    ServerRight,
)
from _camera_ui_tools.camera_ui_sdk.internal import INTERFACE_METHODS

GrantedRights = Mapping[str, Literal["all"] | list[str]]
AccessLookup = Callable[[str, str], Awaitable[GrantedRights | None]]

LOOKUP_TIMEOUT = 5.0
MAX_ENTRIES = 200


class FullAccess:
    def can(self, right: AccessRight, camera_id: str | None = None) -> bool:
        return True

    def cameras(self, right: CameraRight) -> Literal["all"] | Set[str]:
        return "all"


class GrantedAccess:
    def __init__(self, rights: GrantedRights) -> None:
        self._reaches: dict[str, Literal["all"] | Set[str]] = {
            right: "all" if reach == "all" else frozenset(reach) for right, reach in rights.items()
        }

    def can(self, right: AccessRight, camera_id: str | None = None) -> bool:
        reach = self._reaches.get(right, frozenset[str]())
        return reach == "all" or camera_id in reach

    def cameras(self, right: CameraRight) -> Literal["all"] | Set[str]:
        return self._reaches.get(right, frozenset())


class AccessGate:
    def __init__(self, lookup: AccessLookup, logger: LoggerService) -> None:
        self.methods: dict[str, MethodAccess] = {}
        self._lookup = lookup
        self._logger = logger
        self._loaded: dict[str, CallerAccess] = {}
        self._loading: dict[str, asyncio.Task[CallerAccess]] = {}

    def declare(self, method_access: Mapping[str, MethodAccess]) -> None:
        for method, right in INTERFACE_METHODS.items():
            self.methods[method] = {"right": right, "filters": True}
        for method, need in method_access.items():
            problem = _problem_of(need)
            if problem:
                self._logger.error(f'Method "{method}" stays with administrators: {problem}')
                self.methods.pop(method, None)
            else:
                self.methods[method] = need

    async def authorize(self, method: str, args: list[Any], current: RPCCaller) -> None:
        if _is_unrestricted(current):
            return
        need = self.methods.get(method)
        # the server checked its own call, the method only needs to know the user
        if need is not None or not current.viewer:
            try:
                access = await self._load(current)
                if not current.viewer or (need is not None and _allows(need, access, args)):
                    return
            except Exception as error:
                self._logger.warn(f'Could not read what a user may do, "{method}" refused: {error}')
        raise RPCException(ErrorCode.FORBIDDEN.value, f'Permission denied for "{method}"')

    def caller_access(self) -> CallerAccess:
        current = caller()
        if current is None or _is_unrestricted(current):
            return cast(CallerAccess, FullAccess())
        return self._loaded.get(current.access or "") or cast(CallerAccess, GrantedAccess({}))

    async def _load(self, current: RPCCaller) -> CallerAccess:
        if not current.user_id or not current.access:
            raise ValueError("the call names no access")
        access = current.access
        loaded = self._loaded.get(access)
        if loaded is not None:
            return loaded
        task = self._loading.get(access)
        if task is None:
            task = asyncio.create_task(self._fetch(current.user_id, access))
            self._loading[access] = task
            task.add_done_callback(lambda _: self._loading.pop(access, None))
        # others wait for this answer too
        return await asyncio.shield(task)

    async def _fetch(self, user_id: str, access: str) -> CallerAccess:
        try:
            rights = await asyncio.wait_for(self._lookup(user_id, access), LOOKUP_TIMEOUT)
        except TimeoutError:
            raise TimeoutError("the server did not answer") from None
        if rights is None:
            raise LookupError("the server does not know the access")
        granted = cast(CallerAccess, GrantedAccess(rights))
        self._loaded[access] = granted
        if len(self._loaded) > MAX_ENTRIES:
            del self._loaded[next(iter(self._loaded))]
        return granted


# a server that names no user decides by its own list of open methods
def _is_unrestricted(current: RPCCaller) -> bool:
    return not current.user_id or (not current.viewer and not current.access)


def _problem_of(need: MethodAccess) -> str | None:
    right = need.get("right")
    if right in SERVER_RIGHTS:
        return None
    if right not in CAMERA_RIGHTS:
        return f'unknown right "{right}"'
    camera_arg = need.get("cameraArg")
    if camera_arg is None:
        return None if need.get("filters") else f'"{right}" needs cameraArg or filters'
    return None if isinstance(camera_arg, int) and camera_arg >= 0 else "cameraArg is not a position"


def _allows(need: MethodAccess, access: CallerAccess, args: Any) -> bool:
    if need["right"] in SERVER_RIGHTS:
        return access.can(cast(ServerRight, need["right"]))
    right = cast(CameraRight, need["right"])
    camera_arg = need.get("cameraArg")
    if camera_arg is None:
        return len(access.cameras(right)) > 0
    if not isinstance(args, list) or camera_arg >= len(args):
        return False
    camera_id = args[camera_arg]
    return isinstance(camera_id, str) and camera_id != "" and access.can(right, camera_id)
