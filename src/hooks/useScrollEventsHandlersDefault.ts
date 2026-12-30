/* eslint-disable react-hooks/immutability */
import { useCallback } from 'react';
import type { NativeScrollEvent } from 'react-native';
import { State } from 'react-native-gesture-handler';
import {
  scrollTo,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated';
import { ANIMATION_STATUS, SCROLLABLE_STATUS, SHEET_STATE } from '../constants';
import type {
  ScrollEventHandlerCallbackType,
  ScrollEventsHandlersHookType,
} from '../types';
import { webOnlyDependencies } from '../utilities/webOnlyDependencies';
import { useBottomSheetInternal } from './useBottomSheetInternal';

export const useScrollEventsHandlersDefault: ScrollEventsHandlersHookType = (
  scrollableRef,
  scrollableContentOffsetY
) => {
  // hooks
  const {
    animatedSheetState,
    animatedScrollableState,
    animatedScrollableStatus,
    animatedAnimationState,
    animatedHandleGestureState,
  } = useBottomSheetInternal();

  /** where to hold the content while the scrollable is locked. */
  const lockedContentOffsetY = useSharedValue(0);

  /**
   * dragging the handle moves the sheet without scrolling its content, so
   * there may be no scroll event to capture the position from.
   */
  useAnimatedReaction(
    () => animatedHandleGestureState.value === State.ACTIVE,
    isActive => {
      if (isActive) {
        lockedContentOffsetY.value = scrollableContentOffsetY.value;
      }
    },
    webOnlyDependencies([
      animatedHandleGestureState,
      lockedContentOffsetY,
      scrollableContentOffsetY,
    ])
  );

  //#region callbacks
  const restoreLockedPosition = useCallback(
    ({
      contentOffset,
      contentSize,
      contentInset,
      layoutMeasurement,
    }: NativeScrollEvent) => {
      'worklet';
      /**
       * the content may have become shorter since the position was captured.
       */
      const maxContentOffsetY =
        contentSize.height - layoutMeasurement.height + contentInset.bottom;
      const lockPosition = Math.max(
        Math.min(lockedContentOffsetY.value, maxContentOffsetY),
        0
      );
      scrollableContentOffsetY.value = lockPosition;

      /**
       * on iOS `scrollTo` emits its scroll events synchronously, and the native
       * offset is rounded to a pixel so it may never equal `lockPosition`.
       * scrolling again for less than a pixel would recurse and freeze the app.
       */
      if (Math.abs(contentOffset.y - lockPosition) > 0.5) {
        // @ts-ignore
        scrollTo(scrollableRef, 0, lockPosition, false);
      }
    },
    [scrollableRef, scrollableContentOffsetY, lockedContentOffsetY]
  );
  const handleOnScroll: ScrollEventHandlerCallbackType = useCallback(
    event => {
      'worklet';
      const { y } = event.contentOffset;
      /**
       * if sheet position is extended or fill parent, then we reset
       * the locked position to the top.
       */
      if (
        animatedSheetState.value === SHEET_STATE.EXTENDED ||
        animatedSheetState.value === SHEET_STATE.FILL_PARENT
      ) {
        lockedContentOffsetY.value = 0;
      }

      /**
       * if handle gesture state is active, then we capture the offset y position
       * and lock the scrollable with it.
       */
      if (animatedHandleGestureState.value === State.ACTIVE) {
        lockedContentOffsetY.value = y;
      }

      if (animatedScrollableStatus.value === SCROLLABLE_STATUS.LOCKED) {
        restoreLockedPosition(event);
        return;
      }

      scrollableContentOffsetY.value = y;
    },
    [
      restoreLockedPosition,
      lockedContentOffsetY,
      scrollableContentOffsetY,
      animatedScrollableStatus,
      animatedSheetState,
      animatedHandleGestureState,
    ]
  );
  const handleOnBeginDrag: ScrollEventHandlerCallbackType = useCallback(
    ({ contentOffset: { y } }) => {
      'worklet';
      scrollableContentOffsetY.value = y;
      animatedScrollableState.set(state => ({
        ...state,
        contentOffsetY: y,
      }));

      /**
       * if sheet position not extended or fill parent and the scrollable position
       * not at the top, then we should lock the initial scrollable position.
       */
      if (
        animatedSheetState.value !== SHEET_STATE.EXTENDED &&
        animatedSheetState.value !== SHEET_STATE.FILL_PARENT &&
        y > 0
      ) {
        lockedContentOffsetY.value = y;
      } else {
        lockedContentOffsetY.value = 0;
      }
    },
    [
      lockedContentOffsetY,
      scrollableContentOffsetY,
      animatedSheetState,
      animatedScrollableState,
    ]
  );
  const handleOnEndDrag: ScrollEventHandlerCallbackType = useCallback(
    event => {
      'worklet';
      const { y } = event.contentOffset;
      if (animatedScrollableStatus.value === SCROLLABLE_STATUS.LOCKED) {
        restoreLockedPosition(event);
        return;
      }

      if (animatedAnimationState.get().status !== ANIMATION_STATUS.RUNNING) {
        scrollableContentOffsetY.value = y;
        animatedScrollableState.set(state => ({
          ...state,
          contentOffsetY: y,
        }));
      }
    },
    [
      restoreLockedPosition,
      scrollableContentOffsetY,
      animatedAnimationState,
      animatedScrollableStatus,
      animatedScrollableState,
    ]
  );
  const handleOnMomentumEnd: ScrollEventHandlerCallbackType = useCallback(
    event => {
      'worklet';
      const { y } = event.contentOffset;
      if (animatedScrollableStatus.value === SCROLLABLE_STATUS.LOCKED) {
        restoreLockedPosition(event);
        return;
      }

      if (animatedAnimationState.get().status !== ANIMATION_STATUS.RUNNING) {
        scrollableContentOffsetY.value = y;
        animatedScrollableState.set(state => ({
          ...state,
          contentOffsetY: y,
        }));
      }
    },
    [
      restoreLockedPosition,
      scrollableContentOffsetY,
      animatedAnimationState,
      animatedScrollableStatus,
      animatedScrollableState,
    ]
  );
  //#endregion

  return {
    handleOnScroll,
    handleOnBeginDrag,
    handleOnEndDrag,
    handleOnMomentumEnd,
  };
};
