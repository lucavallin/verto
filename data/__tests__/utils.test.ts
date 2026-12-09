import fs from "fs/promises";
import { Data } from "../../types";
import { chunkArray, extendedSlugify, sleep, writeDataFile } from "../utils";

describe("utils", () => {
  describe("extendedSlugify", () => {
    it("should replace '#' with 'sharp' in the slug", () => {
      const text = "Hello #world";
      const expected = "hello-sharpworld";
      expect(extendedSlugify(text)).toEqual(expected);
    });

    it("should replace '+' with 'plus' in the slug", () => {
      const text = "Hello +world";
      const expected = "hello-plusworld";
      expect(extendedSlugify(text)).toEqual(expected);
    });

    it("should convert the text to lowercase", () => {
      const text = "Hello World";
      const expected = "hello-world";
      expect(extendedSlugify(text)).toEqual(expected);
    });

    it("should remove any special characters from the slug", () => {
      const text = "Hello World!";
      const expected = "hello-world";
      expect(extendedSlugify(text)).toEqual(expected);
    });
  });

  describe("writeDataFile", () => {
    it("should write the data to a file", async () => {
      const data: Data = {
        languages: [
          {
            count: 1,
            display: "JavaScript",
            id: "javascript",
          },
        ],
        tags: [
          {
            count: 1,
            display: "UI",
            id: "ui",
          },
        ],
        repositories: [],
      };
      // Don't overwrite the committed data/data.json when running the tests
      const writeFile = jest.spyOn(fs, "writeFile").mockResolvedValue();
      try {
        await writeDataFile(data);
        expect(writeFile).toHaveBeenCalledTimes(1);
        const [filePath, content] = writeFile.mock.calls[0];
        expect(filePath).toBe("data/data.json");
        expect(JSON.parse(content as string)).toEqual(data);
      } finally {
        writeFile.mockRestore();
      }
    });
  });

  describe("chunkArray", () => {
    it("should split an array into chunks of the specified size", () => {
      const arr = [1, 2, 3, 4, 5, 6];
      const chunkSize = 2;
      const expected = [
        [1, 2],
        [3, 4],
        [5, 6],
      ];
      expect(chunkArray(arr, chunkSize)).toEqual(expected);
    });

    it("should return an empty array if the input array is empty", () => {
      const arr: number[] = [];
      const chunkSize = 2;
      const expected: number[][] = [];
      expect(chunkArray(arr, chunkSize)).toEqual(expected);
    });
  });

  describe("sleep", () => {
    it("should wait for the specified amount of time", async () => {
      // Fake timers keep this deterministic: measuring with Date.now() was flaky because
      // real timers can fire a millisecond "early" due to clock rounding.
      jest.useFakeTimers();
      try {
        const ms = 100;
        const resolved = jest.fn();
        const promise = sleep(ms).then(resolved);

        await jest.advanceTimersByTimeAsync(ms - 1);
        expect(resolved).not.toHaveBeenCalled();

        await jest.advanceTimersByTimeAsync(1);
        await promise;
        expect(resolved).toHaveBeenCalledTimes(1);
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
