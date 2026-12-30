#!/usr/bin/env python3
"""Mira's cantina at two angles, one page from the game's own files: python3 tools/iso_demo/build_demo.py"""
import importlib.util
import os

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("mira", os.path.join(os.path.dirname(HERE), "mira_demo", "build_demo.py"))
mira = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mira)

if __name__ == "__main__":
    path, text = mira.build(HERE, "iso_demo.html", {})
    print(path, len(text) // 1024, "KB")
