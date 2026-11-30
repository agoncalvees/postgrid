# Reads `doveconf -n` (Dovecot 2.4) on standard input and prints one line per
# top-level passdb that uses the SQL driver: "<name> <effective scheme>".
#
# Dovecot 2.4 lets the scheme be set inside the passdb block, for example
#   passdb sql {
#     default_password_scheme = BLF-CRYPT
#     query = SELECT ...
#   }
# A global `passdb_default_password_scheme` applies when the block does not set
# its own value, and Dovecot's built-in default is PLAIN. Only names and schemes
# are printed: queries, connection settings and passwords never leave awk.
function trim(value) {
    sub(/^[ \t\r]+/, "", value)
    sub(/[ \t\r]+$/, "", value)
    return value
}
function unquote(value) {
    if (value ~ /^".*"$/) value = substr(value, 2, length(value) - 2)
    return value
}
BEGIN {
    depth = 0
    global_scheme = ""
    count = 0
}
{
    line = trim($0)
    if (line == "" || line ~ /^#/) next
    if (line ~ /\{$/) {
        header = trim(substr(line, 1, length(line) - 1))
        depth++
        if (depth == 1 && header ~ /^passdb([ \t]|$)/) {
            in_passdb = 1
            name = unquote(trim(substr(header, 7)))
            if (name == "") name = "passdb"
            count++
            names[count] = name
            drivers[count] = name
            schemes[count] = ""
        }
        next
    }
    if (line == "}") {
        if (depth == 1) in_passdb = 0
        if (depth > 0) depth--
        next
    }
    equals = index(line, "=")
    if (equals == 0) next
    key = trim(substr(line, 1, equals - 1))
    value = unquote(trim(substr(line, equals + 1)))
    if (depth == 0 && key == "passdb_default_password_scheme") global_scheme = value
    if (depth == 1 && in_passdb) {
        if (key == "driver" || key == "passdb_driver") drivers[count] = value
        if (key == "default_password_scheme" || key == "passdb_default_password_scheme") schemes[count] = value
    }
}
END {
    for (i = 1; i <= count; i++) {
        if (tolower(drivers[i]) != "sql") continue
        scheme = schemes[i] != "" ? schemes[i] : (global_scheme != "" ? global_scheme : "PLAIN")
        print names[i] " " toupper(scheme)
    }
}
