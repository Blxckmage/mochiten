import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";

import { remoteRepository } from "../data/remote";
import { type CalculatorState } from "../lib/states";
import { DbContext } from "../providers/DbProvider";
import Calculator from "./Calculator";

export default function CalculatorRoute() {
  const location = useLocation();
  const state = location.state as CalculatorState | null;
  const roomCode = state?.t === "transfer" ? state.roomCode : undefined;
  const repository = useMemo(
    () => (roomCode ? remoteRepository(roomCode) : null),
    [roomCode],
  );
  useEffect(() => () => repository?.close(), [repository]);
  const calculator = <Calculator />;
  return repository ? (
    <DbContext.Provider value={repository}>{calculator}</DbContext.Provider>
  ) : (
    calculator
  );
}
