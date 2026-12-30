"use client";
import dynamic from "next/dynamic";

/** The page with all the menus, in a file of its own, so a place with `solo` never downloads it. */
export const Start = dynamic(() => import("./start").then((m) => m.Start));
