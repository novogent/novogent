// Stands in for the app's mark in newer code, so a spec can tell which code runs.
import { createElement, Fragment } from "react";
import { Text } from "react-native";
import { Mark as Drawn } from "novogent:mark";

export const Mark = (props) =>
  createElement(
    Fragment,
    null,
    createElement(Drawn, props),
    createElement(Text, { testID: "newCode" }, "New code"),
  );
