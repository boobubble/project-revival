// Every RPC uses the authenticated user's client, never a client-supplied identity.
export function createDeliveryAdapter(client, deviceId) {
  async function rpc(name, args) {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error("dependency_unavailable");
    return data;
  }
  return {
    lease: (target, active = true) =>
      rpc("chat_device_lease", {
        _device_id: deviceId,
        _room_id: target?.roomId ?? null,
        _transport: "websocket",
        _active: active,
      }),
    received: (ids) => rpc("chat_device_received", { _message_ids: ids, _device_id: deviceId }),
    state: (target, ids) =>
      rpc("chat_delivery_state", {
        _room_id: target.roomId,
        _conversation_id: target.conversationId,
        _message_ids: ids,
      }),
  };
}
