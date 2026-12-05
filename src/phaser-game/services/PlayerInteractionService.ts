import { NetworkBridge } from "@/net/NetworkBridge";
import * as OpCodes from "@/net/generated/opcodes";

export function sendPlayerTradeInvite(targetCharacterId: number): void {
  void NetworkBridge.send(
    { action: "invite", targetCharacterId },
    OpCodes.PlayerTradeRequest,
  );
}

export function sendPlayerTradeAccept(tradeId: string): void {
  void NetworkBridge.send(
    { action: "accept", tradeId },
    OpCodes.PlayerTradeRequest,
  );
}

export function sendPlayerTradeDecline(tradeId: string): void {
  void NetworkBridge.send(
    { action: "decline", tradeId },
    OpCodes.PlayerTradeRequest,
  );
}

export function sendPlayerTradeSelectPokemon(
  tradeId: string,
  pokemonRowId: number,
): void {
  void NetworkBridge.send(
    { action: "select", tradeId, pokemonRowId },
    OpCodes.PlayerTradeRequest,
  );
}

export function sendPlayerTradeConfirm(tradeId: string): void {
  void NetworkBridge.send(
    { action: "confirm", tradeId },
    OpCodes.PlayerTradeRequest,
  );
}

export function sendPlayerTradeCancel(tradeId: string): void {
  void NetworkBridge.send(
    { action: "cancel", tradeId },
    OpCodes.PlayerTradeRequest,
  );
}

export function sendPlayerInspectRequest(targetCharacterId: number): void {
  void NetworkBridge.send(
    { targetCharacterId },
    OpCodes.PlayerInspectRequest,
  );
}

export function sendPlayerBattleInvite(targetCharacterId: number): void {
  void NetworkBridge.send(
    { action: "invite", targetCharacterId },
    OpCodes.PlayerBattleInviteRequest,
  );
}

export function sendPlayerBattleInviteRespond(
  inviteId: string,
  action: "accept" | "decline" | "cancel",
): void {
  void NetworkBridge.send(
    { action, inviteId },
    OpCodes.PlayerBattleInviteRequest,
  );
}
