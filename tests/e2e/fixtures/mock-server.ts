import type { Page } from '@playwright/test';

export interface MockServerState {
  roomCode: string;
  occupiedSeats: Set<string>;
  clientIdCounter: number;
}

export class MockWebSocket extends EventTarget {
  private url: string;
  private state: MockServerState;
  private readyState: number = WebSocket.CONNECTING;
  private onmessageCallback: ((event: MessageEvent) => void) | null = null;

  constructor(url: string, state: MockServerState) {
    super();
    this.url = url;
    this.state = state;
    this.initialize();
  }

  private initialize() {
    setTimeout(() => {
      this.readyState = WebSocket.OPEN;
      this.dispatchEvent(new Event('open'));
    }, 100);
  }

  get CONNECTING() { return WebSocket.CONNECTING; }
  get OPEN() { return WebSocket.OPEN; }
  get CLOSING() { return WebSocket.CLOSING; }
  get CLOSED() { return WebSocket.CLOSED; }

  set onmessage(callback: ((event: MessageEvent) => void) | null) {
    this.onmessageCallback = callback;
  }

  get onmessage() {
    return this.onmessageCallback;
  }

  send(data: string) {
    setTimeout(() => {
      const message = JSON.parse(data);
      this.handleMessage(message);
    }, 50);
  }

  close() {
    this.readyState = WebSocket.CLOSED;
  }

  private handleMessage(message: any) {
    if (message.t === 'hello') {
      const clientId = `phone-${this.state.clientIdCounter++}`;

      // Check if seat is already taken
      if (message.seat && this.state.occupiedSeats.has(message.seat)) {
        this.sendMessage({
          t: 'error',
          code: 'seat-taken',
        });
        return;
      }

      // If seat proposed, claim it
      if (message.seat) {
        this.state.occupiedSeats.add(message.seat);
      }

      this.sendMessage({
        t: 'welcome',
        clientId,
      });

      this.sendMessage({
        t: 'state',
        game: {
          bottomWind: '1',
          round: 1,
          roundWind: '1',
          repeats: 0,
          scores: [25000, 25000, 25000, 25000],
          riichiSticks: 0,
          riichi: [false, false, false, false],
          settings: {
            noYakuFu: false,
            noYakuDora: false,
            openTanyao: true,
            ryuuiisouHatsu: false,
            multiYakuman: true,
            doubleYakuman: true,
            kiriageMangan: false,
            kazoeYakuman: true,
            doubleWindFu: true,
            rinshanFu: true,
            sanma: null,
            northYakuhai: false,
            akadora: true,
            usePao: false,
            otherScoring: false,
            disabledYaku: [],
            enabledLocalYaku: [],
          },
        },
        pen: null,
      });

      // Send seat assignments as array
      const seatAssignments = Array.from(this.state.occupiedSeats).map((seat) => ({
        clientId,
        seat,
      }));
      this.sendMessage({
        t: 'seats',
        seats: seatAssignments,
      });
    }
  }

  private sendMessage(message: any) {
    if (this.onmessageCallback) {
      const event = new MessageEvent('message', {
        data: JSON.stringify(message),
      });
      this.onmessageCallback(event);
    }
  }
}

export class BrowserMockServer {
  private state: MockServerState;

  constructor() {
    this.state = {
      roomCode: 'ABCDEF',
      occupiedSeats: new Set(),
      clientIdCounter: 1,
    };
  }

  reset(): BrowserMockServer {
    this.state.occupiedSeats.clear();
    this.state.clientIdCounter = 1;
    return this;
  }

  withOccupiedSeats(...seats: string[]): BrowserMockServer {
    seats.forEach(seat => this.state.occupiedSeats.add(seat));
    return this;
  }

  getState(): MockServerState {
    return Object.freeze({ ...this.state, occupiedSeats: new Set(this.state.occupiedSeats) });
  }

  install(page: Page) {
    page.addInitScript((stateSnapshot) => {
      const originalWebSocket = window.WebSocket;

      (window as any).__E2E_MOCK__ = {
        state: stateSnapshot,
        setOccupiedSeats: (seats: string[]) => {
          stateSnapshot.occupiedSeats = new Set(seats);
        },
      };

      class MockWebSocket extends EventTarget {
        readyState = 0;
        onmessage: ((event: MessageEvent) => void) | null = null;

        constructor(url: string) {
          super();
          setTimeout(() => {
            this.readyState = 1;
            this.dispatchEvent(new Event('open'));
          }, 100);
        }

        send(data: string) {
          setTimeout(() => {
            const message = JSON.parse(data);
            if (message.t === 'hello') {
              const clientId = `phone-${stateSnapshot.clientIdCounter++}`;

              if (message.seat && stateSnapshot.occupiedSeats.has(message.seat)) {
                this.onmessage?.(new MessageEvent('message', {
                  data: JSON.stringify({ t: 'error', code: 'seat-taken' }),
                }));
                return;
              }

              if (message.seat) {
                stateSnapshot.occupiedSeats.add(message.seat);
              }

              this.onmessage?.(new MessageEvent('message', {
                data: JSON.stringify({ t: 'welcome', clientId }),
              }));

              this.onmessage?.(new MessageEvent('message', {
                data: JSON.stringify({
                  t: 'state',
                  game: { bottomWind: '1', round: 1, roundWind: '1', repeats: 0, scores: [25000, 25000, 25000, 25000], riichiSticks: 0, riichi: [false, false, false, false], settings: {} },
                  pen: null,
                }),
              }));

              const seatAssignments = Array.from(stateSnapshot.occupiedSeats).map((seat) => ({
                clientId,
                seat,
              }));
              this.onmessage?.(new MessageEvent('message', {
                data: JSON.stringify({ t: 'seats', seats: seatAssignments }),
              }));
            }
          }, 50);
        }

        close() {
          this.readyState = 3;
        }
      }

      (window as any).WebSocket = MockWebSocket as any;
    }, this.state);
  }
}

export function createMockServer(): BrowserMockServer {
  return new BrowserMockServer();
}
