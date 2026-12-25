// The server owns guest/device identities. No browser credential reaches privileged RPCs.
export function createGuestDeliveryAdapter(admin, guestId, deviceId) {
  async function rpc(name, args) {
    const { data, error } = await admin.rpc(name, args);
    if (error) throw new Error("guest_dependency_unavailable");
    return data;
  }
  return {
    lease: (target, active = true) =>
      rpc("chat_guest_gateway_lease", {
        _guest_id: guestId,
        _device_id: deviceId,
        _room_id: target?.roomId ?? null,
        _active: active,
      }),
    received: (ids, target) =>
      rpc("chat_guest_gateway_received", {
        _guest_id: guestId,
        _device_id: deviceId,
        _room_id: target.roomId,
        _conversation_id: target.conversationId,
        _message_ids: ids,
      }),
    state: (target, ids) =>
      rpc("chat_guest_gateway_state", {
        _user_id: null,
        _guest_id: guestId,
        _room_id: target.roomId,
        _conversation_id: target.conversationId,
        _message_ids: ids,
      }),
  };
}
