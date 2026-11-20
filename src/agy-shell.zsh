# Load from zsh startup to route ordinary AGY sessions through JEV.
# `command agy` still invokes the installed native executable directly.
unalias agy 2>/dev/null
function agy() {
  command jev-agy "$@"
}
