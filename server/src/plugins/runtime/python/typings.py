from enum import Enum
from typing import Any, Literal, NotRequired, TypedDict

from _camera_ui_tools.camera_ui_sdk import (
    Camera,
    MethodAccess,
    ModelSpec,
    PluginInfo,
    PropertySpecOverride,
    SensorDevice,
    SensorPropertySpec,
    SensorSourceState,
    SensorType,
)
from _camera_ui_tools.camera_ui_sdk.internal import PropertyChangedEvent, SensorDeviceState, SensorUse


class ProcessSession(TypedDict):
    runId: str
    level: int
    instanceId: NotRequired[str | None]


class ProcessLoadMessage(TypedDict):
    cameras: list[Camera]
    plugin: PluginInfo
    storage: "PluginStorage"
    session: NotRequired[ProcessSession | None]


class ResumeData(TypedDict):
    runId: str
    instanceId: NotRequired[str | None]


class ProcessMessage(TypedDict):
    type: str
    data: ProcessLoadMessage | ResumeData | None


class ProcessResponse(TypedDict):
    type: str
    error: NotRequired[str | None]
    instanceId: NotRequired[str | None]
    handshake: NotRequired[int]
    resume: NotRequired[bool]
    runId: NotRequired[str | None]
    resumed: NotRequired[bool]
    code: NotRequired[Literal["resume-mismatch"]]
    methodAccess: NotRequired[dict[str, MethodAccess]]


class PLUGIN_STATUS(Enum):
    READY = "ready"
    STARTING = "starting"
    STARTED = "started"
    STOPPING = "stopping"
    STOPPED = "stopped"
    ERROR = "error"
    UNKNOWN = "unknown"
    DISABLED = "disabled"


class PLUGIN_COMMAND(Enum):
    START = "start"
    STOP = "stop"
    RESUME = "resume"


class PluginStorage(TypedDict):
    installPath: str
    storagePath: str


class StoredSensorData(TypedDict):
    id: str
    type: SensorType
    name: str
    displayName: str
    shortName: str
    device: NotRequired[SensorDevice]
    primary: bool
    nativeId: NotRequired[str]
    pluginId: str
    assignedCameraIds: list[str]
    use: NotRequired[SensorUse]
    boundCameraId: NotRequired[str]
    roomId: NotRequired[str]
    exposed: bool
    origin: NotRequired[str]
    address: NotRequired[str]
    sourceState: NotRequired[SensorSourceState]
    connected: bool
    properties: dict[str, Any]
    capabilities: NotRequired[list[str]]
    propertySpecs: NotRequired[dict[str, SensorPropertySpec]]
    propertySpecOverrides: NotRequired[dict[str, PropertySpecOverride]]
    requiresFrames: NotRequired[bool]
    modelSpec: NotRequired[ModelSpec]


class SensorRegistration(TypedDict):
    id: str
    assignedCameraIds: list[str]
    use: NotRequired[SensorUse]
    active: bool
    stateSubject: NotRequired[bool]
    deviceState: SensorDeviceState
    propertySpecs: NotRequired[dict[str, SensorPropertySpec]]


class SensorRefreshedState(TypedDict):
    type: SensorType
    properties: dict[str, Any]
    capabilities: list[str]
    displayName: NotRequired[str]
    deviceState: NotRequired[SensorDeviceState]
    propertySpecs: NotRequired[dict[str, SensorPropertySpec]]


class SensorSpecsChangedEvent(TypedDict):
    sensorId: str
    sensorType: SensorType
    propertySpecs: dict[str, SensorPropertySpec]


class SensorAddedEvent(TypedDict):
    sensor: StoredSensorData
    state: SensorRefreshedState


class SensorAdoptedEvent(TypedDict):
    sensor: StoredSensorData


class SensorSourceChangedEvent(TypedDict):
    sensorId: str
    sourceState: NotRequired[SensorSourceState]
    address: NotRequired[str]


class SensorDeletedEvent(TypedDict):
    sensorId: str
    sensorType: SensorType


class SensorConnectedChangedEvent(TypedDict):
    sensorId: str
    sensorType: SensorType
    connected: bool
    assignedCameraIds: NotRequired[list[str]]


class SensorCapabilitiesChangedEvent(TypedDict):
    sensorId: str
    capabilities: list[str]


class SensorDisplayNameChangedEvent(TypedDict):
    sensorId: str
    displayName: str


class SensorExposedChangedEvent(TypedDict):
    sensorId: str
    sensorType: SensorType
    exposed: bool


class SensorRoomChangedEvent(TypedDict):
    sensorId: str
    roomId: NotRequired[str]


class SensorDeviceChangedEvent(TypedDict):
    sensorId: str
    sensorType: SensorType
    deviceState: SensorDeviceState


class SensorAssignmentChangedEvent(TypedDict):
    sensorId: str
    sensorType: SensorType
    cameraId: str
    assigned: bool


class SensorUseChangedEvent(TypedDict):
    sensorId: str
    pluginId: str
    use: SensorUse


class SensorEventMessage(TypedDict):
    type: Literal[
        "property:changed",
        "sensor:added",
        "sensor:adopted",
        "sensor:source:changed",
        "sensor:deleted",
        "sensor:connected:changed",
        "sensor:displayName:changed",
        "sensor:capabilities:changed",
        "sensor:assignment:changed",
        "sensor:use:changed",
        "sensor:exposed:changed",
        "sensor:device:changed",
        "sensor:specs:changed",
        "sensor:room:changed",
    ]
    data: (
        PropertyChangedEvent
        | SensorAddedEvent
        | SensorAdoptedEvent
        | SensorSourceChangedEvent
        | SensorDeletedEvent
        | SensorConnectedChangedEvent
        | SensorDisplayNameChangedEvent
        | SensorCapabilitiesChangedEvent
        | SensorAssignmentChangedEvent
        | SensorUseChangedEvent
        | SensorExposedChangedEvent
        | SensorDeviceChangedEvent
        | SensorSpecsChangedEvent
        | SensorRoomChangedEvent
    )


class CameraEventMessage(TypedDict):
    type: Literal["removed", "updated", "cameraState", "frameWorkerState"]
    data: NotRequired[Camera | bool]
