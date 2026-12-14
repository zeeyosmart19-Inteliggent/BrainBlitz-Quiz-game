"""The scoring rule, kept pure: values in, values out, no database or clock."""

STREAK_AT = 3
STREAK_BONUS = 100


def score_answer(question, chosen_index, server_elapsed_ms, current_streak):
    """Returns (points, new_streak).

    Same curve as the frontend: 1000 for an instant correct answer, falling in a
    straight line to 500 at the deadline. server_elapsed_ms is the server's own timing.
    """
    if question.type == "poll":
        return 0, current_streak          # nothing to get right or wrong
    if chosen_index != question.correct_index:
        return 0, 0
    used = min(max(server_elapsed_ms / (question.time_limit_seconds * 1000), 0), 1)
    points = int(1000 * (1 - used / 2) + 0.5)
    if question.points_mode == "double":
        points *= 2
    streak = current_streak + 1
    return points + (STREAK_BONUS if streak >= STREAK_AT else 0), streak
