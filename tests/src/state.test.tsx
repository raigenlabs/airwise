import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { act, render, screen } from "@testing-library/react";
import { DEFAULT_HOUSEHOLD_PROFILE } from "@shared/constants.ts";
import { profileReducer } from "../../src/state/profileReducer.ts";
import {
  clearStoredData,
  loadProfile,
  loadSelectedIds,
  saveProfile,
  saveSelectedIds,
} from "../../src/state/storage.ts";
import { ProfileProvider, useProfileDispatch, useProfileState } from "../../src/state/ProfileContext.tsx";
import { makeProfile } from "../helpers/factories.ts";

describe("profileReducer", () => {
  it("updates sensitivities, fields, replaces, resets, and stays immutable", () => {
    const initial = makeProfile();
    const withChild = profileReducer(initial, {
      type: "SET_SENSITIVITY",
      flag: "children",
      value: true,
    });
    assert.equal(withChild.sensitivities.children, true);
    assert.equal(initial.sensitivities.children, false);

    const updated = profileReducer(withChild, {
      type: "UPDATE_PROFILE",
      patch: { commuteMode: "metro", communitySize: 6 },
    });
    assert.equal(updated.commuteMode, "metro");
    assert.equal(updated.communitySize, 6);

    const replaced = profileReducer(updated, {
      type: "REPLACE_PROFILE",
      profile: makeProfile({ purifier: "hepa" }),
    });
    assert.equal(replaced.purifier, "hepa");

    const reset = profileReducer(replaced, { type: "RESET_PROFILE" });
    assert.deepEqual(reset, DEFAULT_HOUSEHOLD_PROFILE);

    const unknownAction = { type: "UNKNOWN" };
    assert.throws(
      () => profileReducer(initial, unknownAction as never),
      /Unhandled discriminated value/,
    );
  });
});

describe("storage", () => {
  it("saves, loads, clears, and handles corrupt JSON, bad schema, and throwing storage", () => {
    assert.deepEqual(loadProfile(), DEFAULT_HOUSEHOLD_PROFILE);
    assert.deepEqual(loadSelectedIds(), []);

    const custom = makeProfile({ commuteMode: "bus", communitySize: 4 });
    saveProfile(custom);
    assert.deepEqual(loadProfile(), custom);

    saveSelectedIds(["run-hepa-purifier", "wear-n95-outdoors"]);
    assert.deepEqual(loadSelectedIds(), ["run-hepa-purifier", "wear-n95-outdoors"]);

    window.localStorage.setItem("airwise.householdProfile.v1", "{bad-json");
    assert.deepEqual(loadProfile(), DEFAULT_HOUSEHOLD_PROFILE);

    window.localStorage.setItem("airwise.householdProfile.v1", JSON.stringify({ commuteMode: "invalid" }));
    assert.deepEqual(loadProfile(), DEFAULT_HOUSEHOLD_PROFILE);

    window.localStorage.setItem("airwise.selectedActions.v1", JSON.stringify({ bad: true }));
    assert.deepEqual(loadSelectedIds(), []);
    window.localStorage.setItem("airwise.selectedActions.v1", "{bad");
    assert.deepEqual(loadSelectedIds(), []);

    clearStoredData();
    assert.deepEqual(loadProfile(), DEFAULT_HOUSEHOLD_PROFILE);
    assert.deepEqual(loadSelectedIds(), []);

    const origStorage = window.localStorage;
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("SecurityError");
      },
    });
    try {
      assert.deepEqual(loadProfile(), DEFAULT_HOUSEHOLD_PROFILE);
      assert.deepEqual(loadSelectedIds(), []);
      saveProfile(custom);
      saveSelectedIds(["x"]);
      clearStoredData();
    } finally {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        value: origStorage,
      });
    }
  });
});

describe("ProfileContext", () => {
  it("exposes separated state and dispatch contexts and throws outside provider", async () => {
    function OutsideReader() {
      useProfileState();
      return null;
    }
    function OutsideDispatch() {
      useProfileDispatch();
      return null;
    }
    assert.throws(() => render(<OutsideReader />), /ProfileProvider/);
    assert.throws(() => render(<OutsideDispatch />), /ProfileProvider/);

    function Harness() {
      const state = useProfileState();
      const dispatch = useProfileDispatch();
      return (
        <div>
          <span data-testid="mode">{state.commuteMode}</span>
          <button
            type="button"
            onClick={() => dispatch({ type: "UPDATE_PROFILE", patch: { commuteMode: "metro" } })}
          >
            Switch
          </button>
        </div>
      );
    }

    render(
      <ProfileProvider>
        <Harness />
      </ProfileProvider>,
    );
    assert.equal(screen.getByTestId("mode").textContent, "car");
    await act(async () => {
      screen.getByRole("button", { name: "Switch" }).click();
    });
    assert.equal(screen.getByTestId("mode").textContent, "metro");
  });
});
