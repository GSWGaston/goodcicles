import type { HomeWidget } from '../types';

// MOCK: não faz nada no aparelho. No real: grava os dados para o widget nativo da tela inicial (Android/iOS)
// e pede a atualização dele. O modelo visual está em components/BedtimeWidgetCard.tsx e na rota /widget.
export const mockWidget: HomeWidget = {
  isMock: true,
  publish() {},
};
